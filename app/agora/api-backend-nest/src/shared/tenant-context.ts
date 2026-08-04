export const DEFAULT_TENANT_ID = 'default';

export function normalizeTenantId(value?: string | null): string {
  const normalized = String(value ?? '').trim();
  return normalized || DEFAULT_TENANT_ID;
}

export function getCurrentTenantId(): string {
  return normalizeTenantId(process.env.TENANT_ID);
}

export function buildTenantCacheKey(
  key: string,
  tenantId = getCurrentTenantId(),
): string {
  return `${tenantId}:${key}`;
}

export function getBullPrefix(tenantId = getCurrentTenantId()): string {
  return `${tenantId}:bull`;
}

export function buildTenantObjectKey(
  filename: string,
  tenantId = getCurrentTenantId(),
): string {
  const normalizedFilename = String(filename || '').replace(/^\/+/, '');
  return `${tenantId}/${normalizedFilename}`;
}
