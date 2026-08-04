const DEFAULT_TENANT_ID = 'default';

export function normalizeTenantId(tenantId?: string | null): string {
  return typeof tenantId === 'string' && tenantId.trim()
    ? tenantId.trim()
    : DEFAULT_TENANT_ID;
}

export function buildTenantDashboardRoom(tenantId?: string | null): string {
  return `tenant:${normalizeTenantId(tenantId)}:dashboard`;
}

export function buildTenantUserRoom(
  tenantId: string | null | undefined,
  userId: string | number,
): string {
  return `tenant:${normalizeTenantId(tenantId)}:user:${String(userId)}`;
}
