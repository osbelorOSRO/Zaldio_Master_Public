import { Server as IOServer, type Socket } from 'socket.io';
import axios from 'axios';
import QRCode from 'qrcode';
import qrcode from 'qrcode-terminal';
import { SessionManager, type ManagedSession } from '../../application/session-manager.js';
import { botState } from '../../infrastructure/config/bot-state.js';
import { logger } from '../../shared/logger.js';
import { env } from '../../config/env.js';
import { readPanelAuthCookie } from './cookieAuth.js';

type DashboardSocket = Socket & {
  data: {
    user?: { id: number; username?: string; rol?: string; permisos?: string[] };
    sessionId?: string;
  };
};

// tenant nuevo: `integraciones` habilita operar el bot. `control_bot` se
// mantiene por compatibilidad con payloads/master legados que todavía lo
// envían como permiso explícito.
export function canOperateBot(permisos: string[] | null | undefined): boolean {
  const normalized = Array.isArray(permisos)
    ? permisos.map((permiso) => String(permiso).trim().toLowerCase())
    : [];
  return normalized.includes('integraciones') || normalized.includes('control_bot');
}

function hasControlBot(socket: DashboardSocket): boolean {
  return canOperateBot(socket.data.user?.permisos);
}

type DashboardEmitter = {
  emit: (event: string, payload?: unknown) => void;
};

type SessionQrState = {
  data: string | null;
  image: string | null;
};

type SessionCommandPayload =
  | boolean
  | string
  | {
      sessionId?: string;
      paused?: boolean;
    }
  | undefined;

const restartQueues = new Map<string, Promise<void>>();
const qrBySession = new Map<string, SessionQrState>();

function getSessionRoom(sessionId: string): string {
  return `wa:session:${sessionId}`;
}

function enqueue<T>(sessionId: string, job: () => Promise<T>): Promise<T> {
  const current = restartQueues.get(sessionId) || Promise.resolve();
  const run = current.then(job, job);
  restartQueues.set(
    sessionId,
    run.then(() => undefined, () => undefined),
  );
  return run;
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

export function resolveDashboardToken(handshake: {
  auth?: { token?: unknown };
  headers?: { cookie?: string };
}): string | null {
  const authToken = handshake.auth?.token;
  if (typeof authToken === 'string' && authToken.trim()) return authToken;
  return readPanelAuthCookie(handshake.headers?.cookie);
}

// tenant y master firman sus JWT con llaves RSA separadas (ver docs-internal/
// activos, plan de separación master/tenant 2026-07-04). Cada backend solo
// valida su propia llave, así que hay que probar contra ambos: primero
// tenant (uso normal, mayoría de las conexiones), y si rechaza el token,
// contra master (panel de master controlando sesiones de un tenant).
async function authenticateDashboardToken(
  token: unknown,
): Promise<{ id: number; username?: string; rol?: string; permisos?: string[] }> {
  if (typeof token !== 'string' || !token.trim()) {
    throw new Error('Token no enviado');
  }

  try {
    const response = await axios.get(`${env.accessBackendUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
      timeout: 5000,
    });
    // /api/auth/me pasa por TransformInterceptor ({ data, message, statusCode }).
    return response.data.data;
  } catch (tenantError: any) {
    // Esperado en cada conexión desde el panel de master (firma con otra
    // llave) — no es una anomalía, por eso queda en debug, no warn.
    logger.debug('Auth contra tenant no validó, probando master', {
      status: tenantError?.response?.status,
    });
    if (!env.masterBackendUrl) throw tenantError;
    try {
      const response = await axios.get(`${env.masterBackendUrl}/api/auth/me`, {
        headers: { Authorization: `Bearer ${token}` },
        timeout: 5000,
      });
      return response.data.data;
    } catch (masterError: any) {
      logger.warn('Auth rechazada por tenant y por master', {
        tenantStatus: tenantError?.response?.status,
        masterStatus: masterError?.response?.status,
      });
      throw masterError;
    }
  }
}

function makeThrottle(maxCalls: number, windowMs: number): () => boolean {
  const timestamps: number[] = [];
  return function (): boolean {
    const now = Date.now();
    while (timestamps.length > 0 && timestamps[0] < now - windowMs) timestamps.shift();
    if (timestamps.length >= maxCalls) return false;
    timestamps.push(now);
    return true;
  };
}

function getRequestedSessionId(
  payload: SessionCommandPayload,
  fallbackSessionId: string,
): string {
  if (typeof payload === 'string' && payload.trim()) {
    return payload.trim();
  }
  if (payload && typeof payload === 'object' && typeof payload.sessionId === 'string') {
    const normalized = payload.sessionId.trim();
    if (normalized) return normalized;
  }
  return fallbackSessionId;
}

function getRequestedPaused(payload: SessionCommandPayload): boolean {
  if (typeof payload === 'boolean') {
    return payload;
  }
  if (payload && typeof payload === 'object' && payload.paused === true) {
    return true;
  }
  return false;
}

function emitSessionsList(io: IOServer, sessionManager: SessionManager): void {
  io.emit('sessions', { items: sessionManager.listSessions() });
}

function emitSessionSnapshot(
  target: DashboardEmitter,
  session: ManagedSession,
): void {
  target.emit('sessionSelected', {
    sessionId: session.sessionId,
    tenantId: session.tenantId,
  });
  target.emit('estadoCompleto', session.runtimeState.snapshotEstado());
  target.emit('stats', session.runtimeState.snapshotStats());
  target.emit('config', botState.snapshot(session.sessionId));

  const qr = qrBySession.get(session.sessionId);
  if (qr?.image) {
    target.emit('qrImage', qr.image);
  } else if (qr?.data) {
    target.emit('qrData', qr.data);
  } else {
    target.emit('qrData', null);
  }
}

function emitSessionState(io: IOServer, session: ManagedSession): void {
  io.to(getSessionRoom(session.sessionId)).emit('estadoCompleto', session.runtimeState.snapshotEstado());
  io.to(getSessionRoom(session.sessionId)).emit('stats', session.runtimeState.snapshotStats());
}

function requireSession(sessionManager: SessionManager, sessionId: string): ManagedSession {
  if (!sessionManager.hasSession(sessionId)) {
    throw new Error(`session_not_found:${sessionId}`);
  }
  return sessionManager.getSession(sessionId);
}

async function ensureSessionStarted(sessionManager: SessionManager, session: ManagedSession): Promise<void> {
  if (session.started) return;
  await sessionManager.startSession(session.sessionId);
}

async function switchSocketSession(
  socket: DashboardSocket,
  sessionManager: SessionManager,
  sessionIdRaw: string | undefined,
): Promise<ManagedSession> {
  const sessionId = String(sessionIdRaw || sessionManager.getDefaultSessionId()).trim()
    || sessionManager.getDefaultSessionId();
  const session = requireSession(sessionManager, sessionId);
  const previousSessionId = socket.data.sessionId;
  if (previousSessionId && previousSessionId !== sessionId) {
    await socket.leave(getSessionRoom(previousSessionId));
  }
  socket.data.sessionId = sessionId;
  await socket.join(getSessionRoom(sessionId));
  emitSessionSnapshot(socket, session);
  return session;
}

export function registerDashboardGateway(io: IOServer, sessionManager: SessionManager): void {
  const boundSessions = new Set<string>();

  const bindSession = (session: ManagedSession): void => {
    if (boundSessions.has(session.sessionId)) return;
    boundSessions.add(session.sessionId);

    session.gateway.onConnectionUpdate(async (update) => {
      if (update.connection === 'open') {
        qrBySession.set(session.sessionId, { data: null, image: null });
      }

      if (update.qr) {
        const qrState: SessionQrState = { data: update.qr, image: null };

        try {
          qrState.image = await QRCode.toDataURL(update.qr, {
            width: 420,
            margin: 2,
            color: { dark: '#000000FF', light: '#FFFFFFFF' },
          });
        } catch {
          qrState.image = null;
        }

        qrBySession.set(session.sessionId, qrState);

        if (qrState.image) {
          io.to(getSessionRoom(session.sessionId)).emit('qrImage', qrState.image);
        }
        io.to(getSessionRoom(session.sessionId)).emit('qrData', update.qr);
        qrcode.generate(update.qr, { small: true });
      }

      emitSessionState(io, session);
      emitSessionsList(io, sessionManager);
    });

    session.gateway.onMessage(() => {
      emitSessionState(io, session);
      emitSessionsList(io, sessionManager);
    });
  };

  for (const item of sessionManager.listSessions()) {
    bindSession(sessionManager.getSession(item.sessionId));
  }

  sessionManager.onSessionRegistered((session) => {
    bindSession(session);
    emitSessionsList(io, sessionManager);
  });

  io.use(async (socket, next) => {
    try {
      const dashboardSocket = socket as DashboardSocket;
      const token = resolveDashboardToken(socket.handshake);
      const user = await authenticateDashboardToken(token);
      dashboardSocket.data.user = user;
      next();
    } catch (error: any) {
      logger.warn(`Socket dashboard WA rechazado: ${error?.message || 'auth invalida'}`);
      next(new Error('No autorizado'));
    }
  });

  io.on('connection', async (rawSocket) => {
    const socket = rawSocket as DashboardSocket;
    const throttleDestructivo = makeThrottle(3, 5 * 60 * 1000);
    const throttlePausa = makeThrottle(10, 60 * 1000);

    emitSessionsList(io, sessionManager);

    try {
      await switchSocketSession(
        socket,
        sessionManager,
        typeof socket.handshake.auth?.sessionId === 'string'
          ? socket.handshake.auth.sessionId
          : undefined,
      );
    } catch (error: any) {
      socket.emit('qrStatus', {
        status: 'error',
        message: error?.message || 'No se pudo seleccionar la sesión',
      });
    }

    socket.on('selectSession', async (payload?: SessionCommandPayload) => {
      try {
        const session = await switchSocketSession(
          socket,
          sessionManager,
          getRequestedSessionId(payload, sessionManager.getDefaultSessionId()),
        );
        socket.emit('qrStatus', {
          status: 'success',
          message: `Sesión activa: ${session.sessionId}`,
        });
      } catch (error: any) {
        socket.emit('qrStatus', {
          status: 'error',
          message: error?.message || 'No se pudo cambiar la sesión',
        });
      }
    });

    socket.on('getSessions', () => {
      socket.emit('sessions', { items: sessionManager.listSessions() });
    });

    socket.on('getStats', () => {
      try {
        const session = requireSession(sessionManager, socket.data.sessionId || sessionManager.getDefaultSessionId());
        socket.emit('stats', session.runtimeState.snapshotStats());
      } catch (error: any) {
        socket.emit('qrStatus', {
          status: 'error',
          message: error?.message || 'No se pudieron obtener las métricas',
        });
      }
    });

    socket.on('getEstado', () => {
      try {
        const session = requireSession(sessionManager, socket.data.sessionId || sessionManager.getDefaultSessionId());
        socket.emit('estadoCompleto', session.runtimeState.snapshotEstado());
        socket.emit('config', botState.snapshot(session.sessionId));
      } catch (error: any) {
        socket.emit('qrStatus', {
          status: 'error',
          message: error?.message || 'No se pudo obtener el estado',
        });
      }
    });

    socket.on('setAutomationPaused', (payload?: SessionCommandPayload) => {
      if (!hasControlBot(socket)) {
        socket.emit('qrStatus', { status: 'error', message: 'Permiso insuficiente (control_bot)' });
        return;
      }
      if (!throttlePausa()) {
        socket.emit('qrStatus', { status: 'error', message: 'Demasiadas solicitudes. Intenta más tarde.' });
        return;
      }

      try {
        const session = requireSession(
          sessionManager,
          getRequestedSessionId(payload, socket.data.sessionId || sessionManager.getDefaultSessionId()),
        );
        const paused = getRequestedPaused(payload);
        botState.setPaused(session.sessionId, paused);
        io.to(getSessionRoom(session.sessionId)).emit('config', botState.snapshot(session.sessionId));
        socket.emit('qrStatus', {
          status: 'success',
          message: paused
            ? `Bot pausado para ${session.sessionId}. La conexión WhatsApp sigue activa.`
            : `Bot reanudado para ${session.sessionId}. La automatización vuelve a procesar mensajes.`,
        });
      } catch (error: any) {
        socket.emit('qrStatus', {
          status: 'error',
          message: error?.message || 'No se pudo actualizar la pausa',
        });
      }
    });

    socket.on('restart', async (payload?: SessionCommandPayload) => {
      if (!hasControlBot(socket)) {
        socket.emit('qrStatus', { status: 'error', message: 'Permiso insuficiente (control_bot)' });
        return;
      }
      if (!throttleDestructivo()) {
        socket.emit('qrStatus', { status: 'error', message: 'Demasiadas solicitudes. Intenta más tarde.' });
        return;
      }
      try {
        const session = requireSession(
          sessionManager,
          getRequestedSessionId(payload, socket.data.sessionId || sessionManager.getDefaultSessionId()),
        );
        await ensureSessionStarted(sessionManager, session);
        socket.emit('qrStatus', { status: 'info', message: `Reiniciando bot ${session.sessionId}...` });
        await enqueue(session.sessionId, async () => {
          await session.gateway.restart({ refreshAuthState: true });
        });
        emitSessionState(io, session);
        socket.emit('qrStatus', { status: 'success', message: `Bot ${session.sessionId} reiniciado` });
      } catch (error: any) {
        logger.error(`Error restart dashboard: ${JSON.stringify(error)}`);
        socket.emit('qrStatus', {
          status: 'error',
          message: error?.message || 'No se pudo reiniciar el bot',
        });
      }
    });

    socket.on('logout', async (payload?: SessionCommandPayload) => {
      if (!hasControlBot(socket)) {
        socket.emit('qrStatus', { status: 'error', message: 'Permiso insuficiente (control_bot)' });
        return;
      }
      if (!throttleDestructivo()) {
        socket.emit('qrStatus', { status: 'error', message: 'Demasiadas solicitudes. Intenta más tarde.' });
        return;
      }
      try {
        const session = requireSession(
          sessionManager,
          getRequestedSessionId(payload, socket.data.sessionId || sessionManager.getDefaultSessionId()),
        );
        await ensureSessionStarted(sessionManager, session);
        socket.emit('qrStatus', {
          status: 'info',
          message: `Cerrando sesión de WhatsApp ${session.sessionId}...`,
        });
        await enqueue(session.sessionId, async () => {
          session.gateway.setPhase('PAIRING');
          try {
            await session.gateway.logout();
          } catch (logoutError) {
            // El logout remoto falla si el socket no está autenticado (p.ej.
            // sesión atascada en pairing) — no debe impedir la limpieza local.
            logger.warn(
              `Logout remoto falló para ${session.sessionId}, se limpia igual el estado local: ${String(logoutError)}`,
            );
          }
          await sleep(1200);
          await session.gateway.restart({ refreshAuthState: true, resetAuth: true });
        });
        socket.emit('qrStatus', {
          status: 'success',
          message: `Sesión ${session.sessionId} cerrada. Esperando QR...`,
        });
      } catch (error: any) {
        logger.error(`Error logout dashboard: ${JSON.stringify(error)}`);
        socket.emit('qrStatus', {
          status: 'error',
          message: error?.message || 'No se pudo cerrar sesión',
        });
      }
    });

    socket.on('generateQR', async (payload?: SessionCommandPayload) => {
      if (!hasControlBot(socket)) {
        socket.emit('qrStatus', { status: 'error', message: 'Permiso insuficiente (control_bot)' });
        return;
      }
      if (!throttleDestructivo()) {
        socket.emit('qrStatus', { status: 'error', message: 'Demasiadas solicitudes. Intenta más tarde.' });
        return;
      }
      try {
        const session = requireSession(
          sessionManager,
          getRequestedSessionId(payload, socket.data.sessionId || sessionManager.getDefaultSessionId()),
        );
        await ensureSessionStarted(sessionManager, session);
        socket.emit('qrStatus', {
          status: 'info',
          message: `Generando nuevo QR para ${session.sessionId}...`,
        });
        await enqueue(session.sessionId, async () => {
          session.gateway.setPhase('PAIRING');
          await session.gateway.restart({ refreshAuthState: true, resetAuth: true });
        });
        socket.emit('qrStatus', {
          status: 'success',
          message: `QR solicitado para ${session.sessionId}. Escanea cuando aparezca.`,
        });
      } catch (error: any) {
        logger.error(`Error generateQR dashboard: ${JSON.stringify(error)}`);
        socket.emit('qrStatus', {
          status: 'error',
          message: error?.message || 'No se pudo generar QR',
        });
      }
    });
  });
}
