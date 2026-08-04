import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';

let originalCwd = process.cwd();
let tempDir = '';

beforeEach(() => {
  originalCwd = process.cwd();
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wa-session-registry-'));
  process.chdir(tempDir);
});

afterEach(() => {
  process.chdir(originalCwd);
  fs.rmSync(tempDir, { recursive: true, force: true });
});

describe('session-registry.repository', () => {
  it('carga vacío cuando no existe archivo', async () => {
    const { loadSessionRegistry, resetSessionRegistryForTests } = await import('./session-registry.repository.js');
    resetSessionRegistryForTests();
    expect(loadSessionRegistry()).toEqual([]);
  });

  it('upsert crea y actualiza registros por sessionId', async () => {
    const {
      loadSessionRegistry,
      upsertSessionRegistryRecord,
      resetSessionRegistryForTests,
    } = await import('./session-registry.repository.js');
    resetSessionRegistryForTests();

    upsertSessionRegistryRecord({
      sessionId: 'default',
      tenantId: 'tenant-a',
      authFolder: 'auth/default',
    });
    upsertSessionRegistryRecord({
      sessionId: 'default',
      tenantId: 'tenant-b',
      authFolder: 'auth/default-v2',
    });

    const records = loadSessionRegistry();
    expect(records).toHaveLength(1);
    expect(records[0].tenantId).toBe('tenant-b');
    expect(records[0].authFolder).toBe('auth/default-v2');
  });
});
