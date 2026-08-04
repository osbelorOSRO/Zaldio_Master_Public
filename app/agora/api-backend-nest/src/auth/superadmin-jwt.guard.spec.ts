import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { SuperadminJwtGuard } from './superadmin-jwt.guard';

const makeContext = (authHeader?: string, cookie?: string) =>
  ({
    switchToHttp: () => ({
      getRequest: () => ({ headers: { authorization: authHeader, cookie } }),
    }),
  }) as any;

const makeAuth = (payload: unknown) => ({
  verificarToken: jest.fn().mockResolvedValue(payload),
});

describe('SuperadminJwtGuard', () => {
  beforeEach(() => {
    process.env.TENANT_ID = 'tenant-a';
  });

  it('lanza UnauthorizedException sin header', async () => {
    const guard = new SuperadminJwtGuard(makeAuth(null) as any);
    await expect(guard.canActivate(makeContext())).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('lanza UnauthorizedException con esquema incorrecto', async () => {
    const guard = new SuperadminJwtGuard(makeAuth(null) as any);
    await expect(guard.canActivate(makeContext('Token abc'))).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('lanza ForbiddenException si rol no es superadmin', async () => {
    const guard = new SuperadminJwtGuard(
      makeAuth({ id: 1, rol: 'agente', tenant_id: 'tenant-a' }) as any,
    );
    await expect(
      guard.canActivate(makeContext('Bearer token')),
    ).rejects.toThrow(ForbiddenException);
  });

  it('devuelve true y setea userPayload con rol superadmin', async () => {
    const payload = { id: 1, rol: 'superadmin', tenant_id: 'tenant-a' };
    const guard = new SuperadminJwtGuard(makeAuth(payload) as any);
    const req: Record<string, unknown> = {
      headers: { authorization: 'Bearer token' },
    };
    const ctx = { switchToHttp: () => ({ getRequest: () => req }) } as any;

    expect(await guard.canActivate(ctx)).toBe(true);
    expect(req.userPayload).toEqual(payload);
  });

  it('acepta token desde cookie HttpOnly para superadmin', async () => {
    const payload = { id: 1, rol: 'superadmin', tenant_id: 'tenant-a' };
    const auth = makeAuth(payload);
    const guard = new SuperadminJwtGuard(auth as any);
    const req: Record<string, unknown> = {
      headers: { cookie: 'agora_panel_token=cookie-token' },
    };
    const ctx = { switchToHttp: () => ({ getRequest: () => req }) } as any;

    expect(await guard.canActivate(ctx)).toBe(true);
    expect(auth.verificarToken).toHaveBeenCalledWith('cookie-token');
  });

  it('lanza ForbiddenException si tenant_id no coincide', async () => {
    const guard = new SuperadminJwtGuard(
      makeAuth({ id: 1, rol: 'superadmin', tenant_id: 'tenant-b' }) as any,
    );
    await expect(
      guard.canActivate(makeContext('Bearer token')),
    ).rejects.toThrow(ForbiddenException);
  });

  it('lanza ForbiddenException en mutación por cookie sin header CSRF', async () => {
    const payload = { id: 1, rol: 'superadmin', tenant_id: 'tenant-a' };
    const auth = makeAuth(payload);
    const guard = new SuperadminJwtGuard(auth as any);
    const req: Record<string, unknown> = {
      method: 'PATCH',
      headers: { cookie: 'agora_panel_token=cookie-token' },
    };
    const ctx = { switchToHttp: () => ({ getRequest: () => req }) } as any;

    await expect(guard.canActivate(ctx)).rejects.toThrow(ForbiddenException);
    expect(auth.verificarToken).not.toHaveBeenCalled();
  });

  it('acepta mutación por cookie con header CSRF correcto', async () => {
    const payload = { id: 1, rol: 'superadmin', tenant_id: 'tenant-a' };
    const guard = new SuperadminJwtGuard(makeAuth(payload) as any);
    const req: Record<string, unknown> = {
      method: 'PATCH',
      headers: {
        cookie: 'agora_panel_token=cookie-token',
        'x-agora-client': 'panel',
      },
    };
    const ctx = { switchToHttp: () => ({ getRequest: () => req }) } as any;

    expect(await guard.canActivate(ctx)).toBe(true);
  });
});
