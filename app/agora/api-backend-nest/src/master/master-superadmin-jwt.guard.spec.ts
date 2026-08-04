import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { MasterSuperadminJwtGuard } from './master-superadmin-jwt.guard';

const makeAuth = (payload: unknown) => ({
  verificarToken: jest.fn().mockResolvedValue(payload),
});

describe('MasterSuperadminJwtGuard', () => {
  it('lanza UnauthorizedException sin header ni cookie', async () => {
    const guard = new MasterSuperadminJwtGuard(makeAuth(null) as any);
    const ctx = {
      switchToHttp: () => ({ getRequest: () => ({ headers: {} }) }),
    } as any;

    await expect(guard.canActivate(ctx)).rejects.toThrow(UnauthorizedException);
  });

  it('lanza UnauthorizedException con esquema incorrecto', async () => {
    const guard = new MasterSuperadminJwtGuard(makeAuth(null) as any);
    const ctx = {
      switchToHttp: () => ({
        getRequest: () => ({ headers: { authorization: 'Token abc' } }),
      }),
    } as any;

    await expect(guard.canActivate(ctx)).rejects.toThrow(UnauthorizedException);
  });

  it('rechaza si rol no es superadmin', async () => {
    const guard = new MasterSuperadminJwtGuard(
      makeAuth({ id: 1, rol: 'admin' }) as any,
    );
    const ctx = {
      switchToHttp: () => ({
        getRequest: () => ({ headers: { authorization: 'Bearer token' } }),
      }),
    } as any;

    await expect(guard.canActivate(ctx)).rejects.toThrow(ForbiddenException);
  });

  it('acepta bearer con rol superadmin y setea userPayload', async () => {
    const payload = { id: 1, rol: 'superadmin' };
    const guard = new MasterSuperadminJwtGuard(makeAuth(payload) as any);
    const req: Record<string, unknown> = {
      headers: { authorization: 'Bearer token' },
    };
    const ctx = { switchToHttp: () => ({ getRequest: () => req }) } as any;

    expect(await guard.canActivate(ctx)).toBe(true);
    expect(req.userPayload).toEqual(payload);
  });

  it('rechaza mutación por cookie sin header CSRF', async () => {
    const auth = makeAuth({ id: 1, rol: 'superadmin' });
    const guard = new MasterSuperadminJwtGuard(auth as any);
    const req = {
      method: 'DELETE',
      headers: { cookie: 'agora_panel_token=cookie-token' },
    };
    const ctx = { switchToHttp: () => ({ getRequest: () => req }) } as any;

    await expect(guard.canActivate(ctx)).rejects.toThrow(ForbiddenException);
    expect(auth.verificarToken).not.toHaveBeenCalled();
  });

  it('acepta mutación por cookie con header CSRF correcto', async () => {
    const auth = makeAuth({ id: 1, rol: 'superadmin' });
    const guard = new MasterSuperadminJwtGuard(auth as any);
    const req: Record<string, unknown> = {
      method: 'PATCH',
      headers: {
        cookie: 'agora_panel_token=cookie-token',
        'x-agora-client': 'panel',
      },
    };
    const ctx = { switchToHttp: () => ({ getRequest: () => req }) } as any;

    expect(await guard.canActivate(ctx)).toBe(true);
    expect(auth.verificarToken).toHaveBeenCalledWith('cookie-token');
  });
});
