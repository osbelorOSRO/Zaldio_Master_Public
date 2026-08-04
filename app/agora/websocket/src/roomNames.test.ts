import { describe, expect, it } from 'vitest';
import {
  buildTenantDashboardRoom,
  buildTenantUserRoom,
  normalizeTenantId,
} from './roomNames.js';

describe('roomNames', () => {
  it('normaliza tenantId con fallback', () => {
    expect(normalizeTenantId('tenant-a')).toBe('tenant-a');
    expect(normalizeTenantId('')).toBe('default');
    expect(normalizeTenantId(undefined)).toBe('default');
  });

  it('construye rooms tenant-aware', () => {
    expect(buildTenantDashboardRoom('tenant-a')).toBe('tenant:tenant-a:dashboard');
    expect(buildTenantUserRoom('tenant-a', 9)).toBe('tenant:tenant-a:user:9');
  });
});
