import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

let originalCwd = process.cwd();
let tempDir = '';

beforeEach(() => {
  originalCwd = process.cwd();
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wa-session-manager-'));
  process.chdir(tempDir);
});

afterEach(() => {
  process.chdir(originalCwd);
  fs.rmSync(tempDir, { recursive: true, force: true });
});

describe('SessionManager', () => {
  it('fusiona tenantId y marca la sesión default en el registro', async () => {
    const { SessionManager } = await import('./session-manager.js');
    const { loadSessionRegistry, resetSessionRegistryForTests } = await import(
      '../infrastructure/config/session-registry.repository.js'
    );
    resetSessionRegistryForTests();

    const manager = new SessionManager({
      defaultSessionId: 'default',
      defaultTenantId: 'agora-core',
      defaultAuthFolder: 'auth',
      sessionsRootFolder: 'auth-sessions',
    });

    manager.registerSession({
      sessionId: 'default',
      authFolder: 'auth/default',
    });

    expect(manager.getSession('default').tenantId).toBeNull();
    expect(manager.listSessions()[0].isDefault).toBe(true);

    manager.registerSession({
      sessionId: 'default',
      tenantId: 'agora-core',
      authFolder: 'auth/default',
    });

    expect(manager.getSession('default').tenantId).toBe('agora-core');
    expect(manager.listSessions()[0].tenantId).toBe('agora-core');
    expect(loadSessionRegistry()[0].tenantId).toBe('agora-core');
  });

  it('elimina una sesión secundaria del registry y del authFolder', async () => {
    const { SessionManager } = await import('./session-manager.js');
    const {
      loadSessionRegistry,
      resetSessionRegistryForTests,
    } = await import('../infrastructure/config/session-registry.repository.js');
    resetSessionRegistryForTests();

    const manager = new SessionManager({
      defaultSessionId: 'default',
      defaultTenantId: 'agora-core',
      defaultAuthFolder: 'auth',
      sessionsRootFolder: 'auth-sessions',
    });

    fs.mkdirSync(path.join(tempDir, 'auth-sessions', 'agora-core-2'), { recursive: true });
    fs.writeFileSync(
      path.join(tempDir, 'auth-sessions', 'agora-core-2', 'creds.json'),
      '{}',
    );

    manager.registerSession({
      sessionId: 'agora-core-2',
      tenantId: 'agora-core',
      authFolder: 'auth-sessions/agora-core-2',
    });

    await manager.deleteSession('agora-core-2');

    expect(manager.hasSession('agora-core-2')).toBe(false);
    expect(loadSessionRegistry()).toEqual([]);
    expect(fs.existsSync(path.join(tempDir, 'auth-sessions', 'agora-core-2'))).toBe(false);
  });
});
