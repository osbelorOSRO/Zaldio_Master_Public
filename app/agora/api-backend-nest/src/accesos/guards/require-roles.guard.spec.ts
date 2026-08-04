import { ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RequireRolesGuard } from './require-roles.guard';

function makeContext(payload?: unknown) {
  return {
    getHandler: () => 'handler',
    getClass: () => 'class',
    switchToHttp: () => ({
      getRequest: () => ({ userPayload: payload }),
    }),
  } as any;
}

describe('RequireRolesGuard', () => {
  it('permite pasar si no hay roles requeridos', () => {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue(undefined),
    } as unknown as Reflector;
    const guard = new RequireRolesGuard(reflector);

    expect(guard.canActivate(makeContext())).toBe(true);
  });

  it('rechaza si falta userPayload', () => {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue(['admin']),
    } as unknown as Reflector;
    const guard = new RequireRolesGuard(reflector);

    expect(() => guard.canActivate(makeContext())).toThrow(ForbiddenException);
  });

  it('acepta si el rol coincide ignorando mayúsculas y espacios', () => {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue([' Admin ', 'supervisor']),
    } as unknown as Reflector;
    const guard = new RequireRolesGuard(reflector);

    expect(guard.canActivate(makeContext({ rol: 'admin' }))).toBe(true);
  });

  it('rechaza si el rol no está permitido', () => {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue(['admin']),
    } as unknown as Reflector;
    const guard = new RequireRolesGuard(reflector);

    expect(() => guard.canActivate(makeContext({ rol: 'agente' }))).toThrow(
      ForbiddenException,
    );
  });
});
