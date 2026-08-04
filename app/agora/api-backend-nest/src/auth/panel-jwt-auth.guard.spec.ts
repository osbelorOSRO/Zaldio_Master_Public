import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { PanelJwtAuthGuard } from './panel-jwt-auth.guard';

const makeContext = (authHeader?: string, cookie?: string) =>
  ({
    switchToHttp: () => ({
      getRequest: () => ({ headers: { authorization: authHeader, cookie } }),
    }),
  }) as any;

const makeAuth = (payload: unknown = { id: 1, tenant_id: 'tenant-a' }) => ({
  verificarToken: jest.fn().mockResolvedValue(payload),
});

describe('PanelJwtAuthGuard', () => {
  beforeEach(() => {
    process.env.TENANT_ID = 'tenant-a';
  });

  it('lanza UnauthorizedException sin header', async () => {
    const guard = new PanelJwtAuthGuard(makeAuth() as any);
    await expect(guard.canActivate(makeContext())).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('lanza UnauthorizedException con esquema incorrecto', async () => {
    const guard = new PanelJwtAuthGuard(makeAuth() as any);
    await expect(guard.canActivate(makeContext('Token abc'))).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('devuelve true y setea userPayload cuando tenant_id coincide', async () => {
    const payload = { id: 1, rol: 'agente', tenant_id: 'tenant-a' };
    const guard = new PanelJwtAuthGuard(makeAuth(payload) as any);
    const req: Record<string, unknown> = {
      headers: { authorization: 'Bearer token' },
    };
    const ctx = { switchToHttp: () => ({ getRequest: () => req }) } as any;

    expect(await guard.canActivate(ctx)).toBe(true);
    expect(req.userPayload).toEqual(payload);
  });

  it('acepta token desde cookie HttpOnly cuando no hay Authorization', async () => {
    const auth = makeAuth({ id: 1, rol: 'agente', tenant_id: 'tenant-a' });
    const guard = new PanelJwtAuthGuard(auth as any);
    const req: Record<string, unknown> = {
      headers: { cookie: 'agora_panel_token=cookie-token' },
    };
    const ctx = { switchToHttp: () => ({ getRequest: () => req }) } as any;

    expect(await guard.canActivate(ctx)).toBe(true);
    expect(auth.verificarToken).toHaveBeenCalledWith('cookie-token');
  });

  it('lanza ForbiddenException cuando tenant_id no coincide', async () => {
    const guard = new PanelJwtAuthGuard(
      makeAuth({ id: 1, tenant_id: 'tenant-b' }) as any,
    );
    await expect(
      guard.canActivate(makeContext('Bearer token')),
    ).rejects.toThrow(ForbiddenException);
  });

  it('lanza ForbiddenException en mutación por cookie sin header CSRF', async () => {
    const auth = makeAuth({ id: 1, rol: 'agente', tenant_id: 'tenant-a' });
    const guard = new PanelJwtAuthGuard(auth as any);
    const req: Record<string, unknown> = {
      method: 'POST',
      headers: { cookie: 'agora_panel_token=cookie-token' },
    };
    const ctx = { switchToHttp: () => ({ getRequest: () => req }) } as any;

    await expect(guard.canActivate(ctx)).rejects.toThrow(ForbiddenException);
    expect(auth.verificarToken).not.toHaveBeenCalled();
  });

  it('acepta mutación por cookie con header CSRF correcto', async () => {
    const auth = makeAuth({ id: 1, rol: 'agente', tenant_id: 'tenant-a' });
    const guard = new PanelJwtAuthGuard(auth as any);
    const req: Record<string, unknown> = {
      method: 'POST',
      headers: {
        cookie: 'agora_panel_token=cookie-token',
        'x-agora-client': 'panel',
      },
    };
    const ctx = { switchToHttp: () => ({ getRequest: () => req }) } as any;

    expect(await guard.canActivate(ctx)).toBe(true);
  });

  it('acepta GET por cookie sin header CSRF', async () => {
    const auth = makeAuth({ id: 1, rol: 'agente', tenant_id: 'tenant-a' });
    const guard = new PanelJwtAuthGuard(auth as any);
    const req: Record<string, unknown> = {
      method: 'GET',
      headers: { cookie: 'agora_panel_token=cookie-token' },
    };
    const ctx = { switchToHttp: () => ({ getRequest: () => req }) } as any;

    expect(await guard.canActivate(ctx)).toBe(true);
  });

  it('acepta mutación por Bearer sin header CSRF', async () => {
    const auth = makeAuth({ id: 1, rol: 'agente', tenant_id: 'tenant-a' });
    const guard = new PanelJwtAuthGuard(auth as any);
    const req: Record<string, unknown> = {
      method: 'DELETE',
      headers: { authorization: 'Bearer token' },
    };
    const ctx = { switchToHttp: () => ({ getRequest: () => req }) } as any;

    expect(await guard.canActivate(ctx)).toBe(true);
  });
});
