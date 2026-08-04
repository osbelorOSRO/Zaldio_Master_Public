import { SetMetadata } from '@nestjs/common';

export const PERMISSION_KEY = 'required_permission';
/**
 * Exige al menos uno de los permisos indicados (semantica OR).
 * Con un solo argumento conserva el comportamiento historico.
 */
export const RequirePermission = (...permissions: string[]) =>
  SetMetadata(PERMISSION_KEY, permissions);
