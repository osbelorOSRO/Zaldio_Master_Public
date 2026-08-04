import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PERMISSION_KEY } from '../decorators/permission.decorator';

@Injectable()
export class RequirePermissionGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<string | string[]>(
      PERMISSION_KEY,
      [context.getHandler(), context.getClass()],
    );
    const requiredList = (Array.isArray(required) ? required : [required])
      .filter((p): p is string => typeof p === 'string' && p.trim() !== '')
      .map((p) => p.trim().toLowerCase());
    if (requiredList.length === 0) return true;

    const payload = context.switchToHttp().getRequest().userPayload;
    if (!payload) throw new ForbiddenException('No autorizado');

    const permisos: string[] = Array.isArray(payload.permisos)
      ? payload.permisos.map((p: string) => p.trim().toLowerCase())
      : [];

    // Semantica OR: basta con uno de los permisos requeridos.
    if (!requiredList.some((permission) => permisos.includes(permission)))
      throw new ForbiddenException('Permiso insuficiente');

    return true;
  }
}
