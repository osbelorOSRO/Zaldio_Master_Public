import { ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RequirePermissionGuard } from './require-permission.guard';

function makeContext(payload?: unknown) {
  return {
    getHandler: () => 'handler',
    getClass: () => 'class',
    switchToHttp: () => ({
      getRequest: () => ({ userPayload: payload }),
    }),
  } as any;
}

describe('RequirePermissionGuard', () => {
  it('permite pasar si no hay permisos requeridos', () => {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue(undefined),
    } as unknown as Reflector;
    const guard = new RequirePermissionGuard(reflector);

    expect(guard.canActivate(makeContext())).toBe(true);
  });

  it('rechaza si falta userPayload', () => {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue('administracion'),
    } as unknown as Reflector;
    const guard = new RequirePermissionGuard(reflector);

    expect(() => guard.canActivate(makeContext())).toThrow(ForbiddenException);
  });

  it('acepta si algún permiso requerido coincide ignorando mayúsculas y espacios', () => {
    const reflector = {
      getAllAndOverride: jest
        .fn()
        .mockReturnValue([' Administracion ', 'otra']),
    } as unknown as Reflector;
    const guard = new RequirePermissionGuard(reflector);

    expect(
      guard.canActivate(
        makeContext({ permisos: ['administracion', 'supervision_threads'] }),
      ),
    ).toBe(true);
  });

  it('rechaza si ningún permiso requerido coincide', () => {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue(['admin', 'otra']),
    } as unknown as Reflector;
    const guard = new RequirePermissionGuard(reflector);

    expect(() =>
      guard.canActivate(makeContext({ permisos: ['operacion_comercial'] })),
    ).toThrow(ForbiddenException);
  });
});
