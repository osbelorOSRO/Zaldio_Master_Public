import path from 'path';
import { mkdir, rm } from 'node:fs/promises';
import { useMultiFileAuthState } from '@whiskeysockets/baileys';
import { env } from '../config/env.js';
import { WhatsAppGateway, type RestartOptions } from './whatsapp.gateway.js';
import { RuntimeState } from '../shared/runtime-state.js';
import {
  bootstrapSessionRegistry,
  loadSessionRegistry,
  syncSessionRegistryFromMaster,
  upsertSessionRegistryRecord,
  deleteSessionRegistryRecord,
  type SessionRegistryRecord,
} from '../infrastructure/config/session-registry.repository.js';
import { logger } from '../shared/logger.js';
import type {
  CoreConnectionUpdate,
  CoreIncomingMessage,
} from '../core/whatsapp/types.js';

export type ManagedSession = {
  sessionId: string;
  tenantId: string | null;
  authFolder: string;
  gateway: WhatsAppGateway;
  runtimeState: RuntimeState;
  started: boolean;
};

type SessionManagerOptions = {
  defaultSessionId: string;
  defaultTenantId?: string | null;
  defaultAuthFolder: string;
  sessionsRootFolder: string;
  onMessage?: (session: ManagedSession, msg: CoreIncomingMessage) => Promise<void> | void;
  onConnectionUpdate?: (
    session: ManagedSession,
    update: CoreConnectionUpdate,
  ) => Promise<void> | void;
  onAppStateSyncIssue?: (session: ManagedSession) => Promise<void> | void;
};

export class SessionManager {
  private readonly sessions = new Map<string, ManagedSession>();
  private readonly onSessionRegisteredCbs: Array<(session: ManagedSession) => Promise<void> | void> = [];

  constructor(private readonly options: SessionManagerOptions) {}

  getDefaultSessionId(): string {
    return this.options.defaultSessionId;
  }

  async hydrateFromRegistry(): Promise<void> {
    await bootstrapSessionRegistry();
    await syncSessionRegistryFromMaster(env.masterBackendUrl);
    const records = loadSessionRegistry();
    for (const record of records) {
      if (!record.enabled) continue;
      this.registerSession(record);
      try {
        await this.startSession(record.sessionId);
      } catch (error) {
        logger.warn('No se pudo iniciar sesión desde registry', {
          sessionId: record.sessionId,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }
  }

  registerSession(input: {
    sessionId: string;
    tenantId?: string | null;
    authFolder?: string;
  }): ManagedSession {
    const sessionId = String(input.sessionId || '').trim();
    if (!sessionId) throw new Error('sessionId requerido');

    const existing = this.sessions.get(sessionId);
    if (existing) {
      const nextTenantId =
        typeof input.tenantId === 'string' && input.tenantId.trim()
          ? input.tenantId.trim()
          : existing.tenantId;
      const nextAuthFolder = String(input.authFolder?.trim() || existing.authFolder).trim();

      let changed = false;
      if (nextTenantId !== existing.tenantId) {
        existing.tenantId = nextTenantId;
        changed = true;
      }
      if (nextAuthFolder && nextAuthFolder !== existing.authFolder) {
        existing.authFolder = nextAuthFolder;
        changed = true;
      }

      if (changed) {
        upsertSessionRegistryRecord({
          sessionId: existing.sessionId,
          tenantId: existing.tenantId,
          authFolder: existing.authFolder,
          enabled: true,
        });
      }

      return existing;
    }

    const authFolder = String(
      input.authFolder?.trim() ||
        (sessionId === this.options.defaultSessionId
          ? this.options.defaultAuthFolder
          : path.join(this.options.sessionsRootFolder, sessionId)),
    ).trim();

    const session: ManagedSession = {
      sessionId,
      tenantId:
        typeof input.tenantId === 'string' && input.tenantId.trim()
          ? input.tenantId.trim()
          : null,
      authFolder,
      gateway: new WhatsAppGateway(),
      runtimeState: new RuntimeState(),
      started: false,
    };

    session.gateway.onMessage((msg) => {
      session.runtimeState.markIncoming();
      return this.options.onMessage?.(session, msg);
    });
    session.gateway.onConnectionUpdate((update) => {
      session.runtimeState.setConnection(update.connection);
      if (update.connection === 'open') {
        try {
          session.runtimeState.setNumero(
            session.gateway.getSocket().user?.id?.split(':')[0] ?? null,
          );
        } catch {
          session.runtimeState.setNumero(null);
        }
        session.runtimeState.markConexionOpen();
      }
      return this.options.onConnectionUpdate?.(session, update);
    });
    session.gateway.onAppStateSyncIssue(() =>
      this.options.onAppStateSyncIssue?.(session),
    );

    this.sessions.set(sessionId, session);
    upsertSessionRegistryRecord({
      sessionId,
      tenantId: session.tenantId,
      authFolder: session.authFolder,
      enabled: true,
    });
    for (const cb of this.onSessionRegisteredCbs) {
      void cb(session);
    }
    return session;
  }

  async createSession(input: {
    sessionId: string;
    tenantId?: string | null;
    authFolder?: string;
    start?: boolean;
  }): Promise<ManagedSession> {
    const session = this.registerSession(input);
    if (input.start !== false) {
      await this.startSession(session.sessionId);
    }
    return session;
  }

  async startSession(sessionId: string): Promise<ManagedSession> {
    const session = this.requireSession(sessionId);
    if (session.started) return session;
    await mkdir(session.authFolder, { recursive: true });
    const { state, saveCreds } = await useMultiFileAuthState(session.authFolder);
    await session.gateway.initialize(state, saveCreds, session.authFolder);
    session.started = true;
    return session;
  }

  async restartSession(
    sessionId: string,
    options: RestartOptions = {},
  ): Promise<ManagedSession> {
    const session = this.requireSession(sessionId);
    if (!session.started) {
      return this.startSession(sessionId);
    }
    await session.gateway.restart(options);
    return session;
  }

  async logoutSession(sessionId: string): Promise<ManagedSession> {
    const session = this.requireSession(sessionId);
    if (!session.started) throw new Error(`session_not_started:${sessionId}`);
    session.gateway.setPhase('PAIRING');
    try {
      await session.gateway.logout();
    } catch (error) {
      // El logout remoto falla si el socket no está autenticado (p.ej.
      // sesión atascada en pairing) — no debe impedir la limpieza local.
      logger.warn(
        `Logout remoto falló para ${sessionId}, se limpia igual el estado local: ${String(error)}`,
      );
    }
    await session.gateway.restart({ refreshAuthState: true, resetAuth: true });
    return session;
  }

  async deleteSession(sessionId: string): Promise<void> {
    const normalized = String(sessionId || '').trim();
    if (!normalized) throw new Error('sessionId requerido');
    if (normalized === this.options.defaultSessionId) {
      throw new Error(`default_session_cannot_be_deleted:${normalized}`);
    }

    const session = this.requireSession(normalized);

    if (session.started) {
      try {
        await session.gateway.logout();
      } catch (error) {
        logger.warn(
          `Logout remoto falló para ${normalized}, se elimina igual el estado local: ${String(error)}`,
        );
      }
    }

    await rm(session.authFolder, { recursive: true, force: true });
    this.sessions.delete(normalized);
    deleteSessionRegistryRecord(normalized);
  }

  listSessions(): Array<{
    sessionId: string;
    tenantId: string | null;
    authFolder: string;
    started: boolean;
    phase: string;
    isDefault: boolean;
    health: ReturnType<RuntimeState['snapshotEstado']>;
  }> {
    return [...this.sessions.values()]
      .map((session) => ({
        sessionId: session.sessionId,
        tenantId: session.tenantId,
        authFolder: session.authFolder,
        started: session.started,
        phase: session.gateway.getPhase(),
        isDefault: session.sessionId === this.options.defaultSessionId,
        health: session.runtimeState.snapshotEstado(),
      }))
      .sort((a, b) => a.sessionId.localeCompare(b.sessionId, 'en'));
  }

  getSessionHealth(sessionId?: string) {
    const session = this.requireSession(sessionId || this.options.defaultSessionId);
    return {
      sessionId: session.sessionId,
      tenantId: session.tenantId,
      authFolder: session.authFolder,
      started: session.started,
      phase: session.gateway.getPhase(),
      isDefault: session.sessionId === this.options.defaultSessionId,
      health: session.runtimeState.snapshotEstado(),
      stats: session.runtimeState.snapshotStats(),
    };
  }

  getGateway(sessionId?: string): WhatsAppGateway {
    return this.requireSession(sessionId || this.options.defaultSessionId).gateway;
  }

  getSession(sessionId?: string): ManagedSession {
    return this.requireSession(sessionId || this.options.defaultSessionId);
  }

  hasSession(sessionId: string): boolean {
    return this.sessions.has(sessionId);
  }

  onSessionRegistered(callback: (session: ManagedSession) => Promise<void> | void): void {
    this.onSessionRegisteredCbs.push(callback);
  }

  private requireSession(sessionId: string): ManagedSession {
    const session = this.sessions.get(sessionId);
    if (!session) throw new Error(`session_not_found:${sessionId}`);
    return session;
  }
}
