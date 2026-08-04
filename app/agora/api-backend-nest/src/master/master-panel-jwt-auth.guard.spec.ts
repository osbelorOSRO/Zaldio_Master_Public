import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { MasterPanelJwtAuthGuard } from './master-panel-jwt-auth.guard';

const makeAuth = (payload: unknown = { id: 1, rol: 'admin' }) => ({
  verificarToken: jest.fn().mockResolvedValue(payload),
});

describe('MasterPanelJwtAuthGuard', () => {
  it('lanza UnauthorizedException sin header ni cookie', async () => {
    const guard = new MasterPanelJwtAuthGuard(makeAuth() as any);
    const ctx = {
      switchToHttp: () => ({ getRequest: () => ({ headers: {} }) }),
    } as any;

    await expect(guard.canActivate(ctx)).rejects.toThrow(UnauthorizedException);
  });

  it('lanza UnauthorizedException con esquema incorrecto', async () => {
    const guard = new MasterPanelJwtAuthGuard(makeAuth() as any);
    const ctx = {
      switchToHttp: () => ({
        getRequest: () => ({ headers: { authorization: 'Token abc' } }),
      }),
    } as any;

    await expect(guard.canActivate(ctx)).rejects.toThrow(UnauthorizedException);
  });

  it('acepta bearer y setea userPayload sin validar tenant_id', async () => {
    const payload = { id: 1, rol: 'admin' };
    const guard = new MasterPanelJwtAuthGuard(makeAuth(payload) as any);
    const req: Record<string, unknown> = {
      headers: { authorization: 'Bearer token' },
    };
    const ctx = { switchToHttp: () => ({ getRequest: () => req }) } as any;

    expect(await guard.canActivate(ctx)).toBe(true);
    expect(req.userPayload).toEqual(payload);
  });

  it('rechaza mutación por cookie sin header CSRF', async () => {
    const auth = makeAuth({ id: 1, rol: 'admin' });
    const guard = new MasterPanelJwtAuthGuard(auth as any);
    const req = {
      method: 'POST',
      headers: { cookie: 'agora_panel_token=cookie-token' },
    };
    const ctx = { switchToHttp: () => ({ getRequest: () => req }) } as any;

    await expect(guard.canActivate(ctx)).rejects.toThrow(ForbiddenException);
    expect(auth.verificarToken).not.toHaveBeenCalled();
  });

  it('acepta mutación por cookie con header CSRF correcto', async () => {
    const auth = makeAuth({ id: 1, rol: 'admin' });
    const guard = new MasterPanelJwtAuthGuard(auth as any);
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
