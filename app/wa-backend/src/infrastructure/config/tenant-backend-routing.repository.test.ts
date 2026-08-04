import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

let originalCwd = process.cwd();
let tempDir = '';

beforeEach(() => {
  originalCwd = process.cwd();
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wa-tenant-routing-'));
  process.chdir(tempDir);
  process.env.API_BACKEND_URL = 'http://api-backend:4001';
  process.env.ABACKEND_INTERNAL_URL = 'http://abackend:4001';
  process.env.MEDIA_BASE_URL = 'http://minio:9000';
  process.env.BAILEYS_INTERNAL_TOKEN = 'test-token';
  process.env.WA_BACKEND_ROUTING_ALLOWED_HOSTS =
    'backend-a,backend-a-v2,backend-b';
});

afterEach(() => {
  process.chdir(originalCwd);
  delete process.env.WA_BACKEND_ROUTING_ALLOWED_HOSTS;
  fs.rmSync(tempDir, { recursive: true, force: true });
});

describe('tenant-backend-routing.repository', () => {
  it('carga vacío cuando no existe archivo', async () => {
    const { loadTenantBackendRoutes } = await import('./tenant-backend-routing.repository.js');
    expect(loadTenantBackendRoutes()).toEqual([]);
  });

  it('upsert crea y actualiza registros por tenantId', async () => {
    const {
      loadTenantBackendRoutes,
      upsertTenantBackendRoute,
    } = await import('./tenant-backend-routing.repository.js');

    upsertTenantBackendRoute({
      tenantId: 'tenant-a',
      backendUrl: 'http://backend-a:4001',
    });
    upsertTenantBackendRoute({
      tenantId: 'tenant-a',
      backendUrl: 'http://backend-a-v2:4001/',
    });

    const records = loadTenantBackendRoutes();
    expect(records).toHaveLength(1);
    expect(records[0].tenantId).toBe('tenant-a');
    expect(records[0].backendUrl).toBe('http://backend-a-v2:4001');
  });

  it('resuelve backend por tenant y hace fallback al backend por defecto', async () => {
    const {
      resolveTenantBackendUrl,
      upsertTenantBackendRoute,
    } = await import('./tenant-backend-routing.repository.js');

    upsertTenantBackendRoute({
      tenantId: 'tenant-b',
      backendUrl: 'http://backend-b:4001',
    });

    expect(resolveTenantBackendUrl('tenant-b')).toBe('http://backend-b:4001');
    expect(resolveTenantBackendUrl('tenant-missing')).toBe('http://api-backend:4001');
  });

  it('rechaza backendUrl con host fuera de la allowlist', async () => {
    const { upsertTenantBackendRoute, isAllowedBackendUrl } = await import(
      './tenant-backend-routing.repository.js'
    );

    // Host interno conocido (API_BACKEND_URL) y host declarado: permitidos.
    expect(isAllowedBackendUrl('http://api-backend:4001')).toBe(true);
    expect(isAllowedBackendUrl('http://backend-a:4001')).toBe(true);

    // Host externo arbitrario (exfiltración): rechazado.
    expect(isAllowedBackendUrl('http://attacker.example.com')).toBe(false);
    // Esquema no http(s) y credenciales embebidas: rechazados.
    expect(isAllowedBackendUrl('ftp://backend-a')).toBe(false);
    expect(isAllowedBackendUrl('http://user:pass@backend-a')).toBe(false);

    expect(() =>
      upsertTenantBackendRoute({
        tenantId: 'tenant-evil',
        backendUrl: 'http://attacker.example.com',
      }),
    ).toThrow('backendUrl no permitido');
  });
});
