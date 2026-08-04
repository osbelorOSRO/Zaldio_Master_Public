import type { ManagedSession } from '../../application/session-manager.js';
import { logger } from '../../shared/logger.js';

type HourBucketStats = {
  close428: number;
  close503: number;
  reconnectCount: number;
  reconnectMsTotal: number;
  reconnectMsMax: number;
};

type SessionSupervisorState = {
  reconnectTimeout: NodeJS.Timeout | null;
  isReconnecting: boolean;
  pairingAttempts: number;
  connectedRetries: number;
  reconnectStartedAt: number | null;
  reconnectCooldownUntil: number;
  appStateResets: number;
  lastAppStateResetAt: number;
  lastConnectionOpenAt: number;
  reconnectEvents: number[];
  appStateMismatchEvents: number[];
  hourlyStats: Map<string, HourBucketStats>;
};

export type SessionDiagnostic = {
  sessionId: string;
  reconnectWindow: { windowMs: number; count: number; threshold: number };
  cooldownUntil: string | null;
  currentHour: {
    close428: number;
    close503: number;
    reconnectCount: number;
    reconnectAvgMs: number;
    reconnectMaxMs: number;
  };
  appStateSyncResets: number;
};

const RECONNECT_ALERT_WINDOW_MS = 15 * 60_000;
const RECONNECT_ALERT_THRESHOLD = 8;
const RECONNECT_COOLDOWN_MS = 2 * 60_000;
const APP_STATE_SYNC_RESET_COOLDOWN_MS = 30 * 60_000;
const APP_STATE_SYNC_GRACE_MS = 90_000;
const APP_STATE_SYNC_WINDOW_MS = 45_000;
const APP_STATE_SYNC_THRESHOLD = 3;
const HOURLY_STATS_RETENTION = 72;

function hourBucketKey(ts = Date.now()): string {
  return new Date(ts).toISOString().slice(0, 13);
}

function createEmptyHourBucket(): HourBucketStats {
  return { close428: 0, close503: 0, reconnectCount: 0, reconnectMsTotal: 0, reconnectMsMax: 0 };
}

function backoffExp(attempt: number, baseMs: number, maxMs: number): number {
  return Math.min(maxMs, baseMs * Math.pow(2, Math.max(1, attempt) - 1));
}

function withJitter(delayMs: number): number {
  return Math.max(1000, Math.round(delayMs * (0.85 + Math.random() * 0.30)));
}

export class SessionSupervisor {
  private readonly supervisedSessions = new Set<string>();
  private readonly states = new Map<string, SessionSupervisorState>();

  private ensureState(sessionId: string): SessionSupervisorState {
    let state = this.states.get(sessionId);
    if (state) return state;

    state = {
      reconnectTimeout: null,
      isReconnecting: false,
      pairingAttempts: 0,
      connectedRetries: 0,
      reconnectStartedAt: null,
      reconnectCooldownUntil: 0,
      appStateResets: 0,
      lastAppStateResetAt: 0,
      lastConnectionOpenAt: 0,
      reconnectEvents: [],
      appStateMismatchEvents: [],
      hourlyStats: new Map(),
    };
    this.states.set(sessionId, state);
    return state;
  }

  private ensureHourBucket(state: SessionSupervisorState, ts = Date.now()): HourBucketStats {
    const key = hourBucketKey(ts);
    let bucket = state.hourlyStats.get(key);
    if (!bucket) {
      bucket = createEmptyHourBucket();
      state.hourlyStats.set(key, bucket);
      while (state.hourlyStats.size > HOURLY_STATS_RETENTION) {
        const oldestKey = state.hourlyStats.keys().next().value as string | undefined;
        if (!oldestKey) break;
        state.hourlyStats.delete(oldestKey);
      }
    }
    return bucket;
  }

  private pruneReconnectEvents(state: SessionSupervisorState, now = Date.now()): void {
    while (
      state.reconnectEvents.length > 0 &&
      now - state.reconnectEvents[0] > RECONNECT_ALERT_WINDOW_MS
    ) {
      state.reconnectEvents.shift();
    }
  }

  private registerCloseMetric(state: SessionSupervisorState, code?: number): void {
    const bucket = this.ensureHourBucket(state);
    if (code === 428) bucket.close428 += 1;
    if (code === 503) bucket.close503 += 1;
  }

  private registerReconnectDuration(state: SessionSupervisorState, durationMs: number): void {
    const bucket = this.ensureHourBucket(state);
    bucket.reconnectCount += 1;
    bucket.reconnectMsTotal += durationMs;
    bucket.reconnectMsMax = Math.max(bucket.reconnectMsMax, durationMs);
  }

  private pruneAppStateMismatchEvents(state: SessionSupervisorState, now = Date.now()): void {
    while (
      state.appStateMismatchEvents.length > 0 &&
      now - state.appStateMismatchEvents[0] > APP_STATE_SYNC_WINDOW_MS
    ) {
      state.appStateMismatchEvents.shift();
    }
  }

  private clearReconnectTimer(state: SessionSupervisorState): void {
    if (state.reconnectTimeout) {
      clearTimeout(state.reconnectTimeout);
      state.reconnectTimeout = null;
    }
  }

  private scheduleRestart(
    session: ManagedSession,
    state: SessionSupervisorState,
    delayMs: number,
    reason: string,
    options?: { refreshAuthState?: boolean; resetAuth?: boolean; resetAppStateSync?: boolean },
  ): void {
    this.clearReconnectTimer(state);
    const now = Date.now();
    this.pruneReconnectEvents(state, now);

    if (state.reconnectEvents.length > RECONNECT_ALERT_THRESHOLD) {
      state.reconnectCooldownUntil = Math.max(
        state.reconnectCooldownUntil,
        now + RECONNECT_COOLDOWN_MS,
      );
      logger.warn('Reconexiones altas detectadas', {
        sessionId: session.sessionId,
        reconnectEvents: state.reconnectEvents.length,
        windowMinutes: RECONNECT_ALERT_WINDOW_MS / 60000,
        cooldownSeconds: RECONNECT_COOLDOWN_MS / 1000,
      });
    }

    const cooldownWait =
      state.reconnectCooldownUntil > now ? state.reconnectCooldownUntil - now : 0;
    const effectiveDelay = withJitter(Math.max(delayMs, cooldownWait));

    logger.info('Restart programado', {
      sessionId: session.sessionId,
      reason,
      delaySeconds: Math.round(effectiveDelay / 1000),
    });

    state.reconnectTimeout = setTimeout(async () => {
      if (state.isReconnecting) return;
      state.isReconnecting = true;
      try {
        logger.info('Restart de sesión', { sessionId: session.sessionId, reason });
        await session.gateway.restart(options);
      } catch (err) {
        logger.error('Error en restart de sesión', {
          sessionId: session.sessionId,
          reason,
          error: String(err),
        });
      } finally {
        state.isReconnecting = false;
      }
    }, effectiveDelay);
  }

  bind(session: ManagedSession): void {
    if (this.supervisedSessions.has(session.sessionId)) return;
    this.supervisedSessions.add(session.sessionId);
    const state = this.ensureState(session.sessionId);

    session.gateway.onAppStateSyncIssue(() => {
      const now = Date.now();

      if (
        state.lastConnectionOpenAt > 0 &&
        now - state.lastConnectionOpenAt < APP_STATE_SYNC_GRACE_MS
      ) {
        logger.warn('App-state mismatch detectado en ventana de gracia', {
          sessionId: session.sessionId,
        });
        return;
      }

      state.appStateMismatchEvents.push(now);
      this.pruneAppStateMismatchEvents(state, now);

      if (state.appStateMismatchEvents.length < APP_STATE_SYNC_THRESHOLD) {
        logger.warn('App-state mismatch detectado; esperando confirmación', {
          sessionId: session.sessionId,
          count: state.appStateMismatchEvents.length,
          threshold: APP_STATE_SYNC_THRESHOLD,
        });
        return;
      }

      if (now - state.lastAppStateResetAt < APP_STATE_SYNC_RESET_COOLDOWN_MS) {
        logger.warn('App-state mismatch detectado durante cooldown de reset', {
          sessionId: session.sessionId,
        });
        return;
      }

      state.lastAppStateResetAt = now;
      state.appStateResets += 1;
      state.appStateMismatchEvents.length = 0;

      logger.warn('App-state mismatch detectado; se agenda reset controlado', {
        sessionId: session.sessionId,
      });
      this.scheduleRestart(session, state, 2500, 'APP_STATE_SYNC_MISMATCH', {
        refreshAuthState: true,
        resetAppStateSync: true,
      });
    });

    session.gateway.onConnectionUpdate((update) => {
      const connection = update.connection;
      const code = (update.lastDisconnect as any)?.error?.output?.statusCode;
      const phase = session.gateway.getPhase();

      if (connection === 'open') {
        session.gateway.setPhase('CONNECTED');
        state.pairingAttempts = 0;
        state.connectedRetries = 0;
        this.clearReconnectTimer(state);
        state.lastConnectionOpenAt = Date.now();
        state.appStateMismatchEvents.length = 0;

        if (state.reconnectStartedAt !== null) {
          this.registerReconnectDuration(state, Date.now() - state.reconnectStartedAt);
          state.reconnectStartedAt = null;
        }
        logger.info('WhatsApp conectado', { sessionId: session.sessionId });
        return;
      }

      if (connection !== 'close') return;

      if (state.reconnectStartedAt === null) state.reconnectStartedAt = Date.now();
      state.reconnectEvents.push(Date.now());
      this.pruneReconnectEvents(state);
      this.registerCloseMetric(state, code);

      logger.warn('Cierre de conexión WhatsApp detectado', {
        sessionId: session.sessionId,
        code: code ?? 'sin-codigo',
        phase,
      });

      if (phase === 'PAIRING') {
        state.pairingAttempts++;
        const delay = backoffExp(state.pairingAttempts, 2000, 60000);
        logger.info('Reintento de pairing programado', {
          sessionId: session.sessionId,
          attempt: state.pairingAttempts,
          delaySeconds: delay / 1000,
        });
        this.scheduleRestart(session, state, delay, `PAIRING code=${code ?? 'N/A'}`, {
          refreshAuthState: true,
          resetAuth: code === 401,
        });
        return;
      }

      if (code === 401) {
        logger.warn('401 en CONNECTED; volver a PAIRING', { sessionId: session.sessionId });
        session.gateway.setPhase('PAIRING');
        state.pairingAttempts = 0;
        state.connectedRetries = 0;
        this.scheduleRestart(session, state, 1000, 'CONNECTED 401 -> PAIRING', {
          refreshAuthState: true,
          resetAuth: true,
        });
        return;
      }

      if (code === 515) {
        this.scheduleRestart(session, state, 1000, 'CONNECTED 515');
        return;
      }

      if ([408, 428, 500, 503].includes(code)) {
        state.connectedRetries++;
        const delay = backoffExp(state.connectedRetries, 3000, 120000);
        this.scheduleRestart(session, state, delay, `CONNECTED red ${code}`);
        return;
      }

      state.connectedRetries++;
      this.scheduleRestart(
        session,
        state,
        backoffExp(state.connectedRetries, 5000, 90000),
        `CONNECTED fallback ${code ?? 'N/A'}`,
      );
    });
  }

  getDiagnostics(): SessionDiagnostic[] {
    return [...this.states.entries()]
      .map(([sessionId, state]) => {
        this.pruneReconnectEvents(state);
        const bucket = state.hourlyStats.get(hourBucketKey()) ?? createEmptyHourBucket();
        const reconnectAvgMs =
          bucket.reconnectCount > 0
            ? Math.round(bucket.reconnectMsTotal / bucket.reconnectCount)
            : 0;
        return {
          sessionId,
          reconnectWindow: {
            windowMs: RECONNECT_ALERT_WINDOW_MS,
            count: state.reconnectEvents.length,
            threshold: RECONNECT_ALERT_THRESHOLD,
          },
          cooldownUntil:
            state.reconnectCooldownUntil > Date.now()
              ? new Date(state.reconnectCooldownUntil).toISOString()
              : null,
          currentHour: {
            close428: bucket.close428,
            close503: bucket.close503,
            reconnectCount: bucket.reconnectCount,
            reconnectAvgMs,
            reconnectMaxMs: bucket.reconnectMsMax,
          },
          appStateSyncResets: state.appStateResets,
        };
      })
      .sort((a, b) => a.sessionId.localeCompare(b.sessionId, 'en'));
  }
}
