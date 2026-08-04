import { ForbiddenException } from '@nestjs/common';
import {
  getCurrentTenantId,
  normalizeTenantId,
} from '../shared/tenant-context';

export function assertPayloadTenantScope(payload: {
  tenant_id?: unknown;
}): string {
  const tokenTenantId =
    typeof payload?.tenant_id === 'string'
      ? normalizeTenantId(payload.tenant_id)
      : '';
  const expectedTenantId = getCurrentTenantId();

  if (!tokenTenantId) {
    throw new ForbiddenException('Token sin tenant_id');
  }

  if (tokenTenantId !== expectedTenantId) {
    throw new ForbiddenException('Token no pertenece a este tenant');
  }

  return tokenTenantId;
}
