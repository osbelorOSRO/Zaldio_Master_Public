import dns from 'dns';
dns.setDefaultResultOrder('ipv4first');
import express from 'express';
import http from 'http';
import cors from 'cors';
import path from 'path';
import { Server as IOServer } from 'socket.io';
import { env } from './config/env.js';
import { botState } from './infrastructure/config/bot-state.js';
import {
  bootstrapTenantBackendRoutes,
  resolveTenantBackendUrl,
} from './infrastructure/config/tenant-backend-routing.repository.js';
import { createRoutes } from './interfaces/http/routes/routes.js';
import { registerDashboardGateway } from './interfaces/websocket/dashboard.gateway.js';
import { HandleIncomingMessageUseCase } from './application/use-cases/handle-incoming.usecase.js';
import { SessionManager } from './application/session-manager.js';
import { SessionSupervisor } from './infrastructure/session/session-supervisor.js';
import { sanitizeSensitiveSignalLogs } from './infrastructure/signal-log-sanitizer.js';
import { requestIdMiddleware } from './infrastructure/http/middleware/request-id.middleware.js';
import { logger } from './shared/logger.js';

async function bootstrap() {
  sanitizeSensitiveSignalLogs();
  await botState.init({ defaultSessionId: env.defaultSessionId });

  const app = express();
  app.use(express.json({ limit: '50mb', strict: false }));
  app.use(express.urlencoded({ extended: true }));
  app.use(requestIdMiddleware);

  const allowedOrigins = (env.corsAllowedOrigins || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  app.use(
    cors({
      origin: allowedOrigins.length > 0 ? allowedOrigins : false,
      credentials: true,
    }),
  );
  app.set('trust proxy', env.trustProxy);
  app.use(express.static(path.join(process.cwd(), 'public')));

  app.get('/ui', (_req, res) => {
    res.sendFile(path.join(process.cwd(), 'public', 'index.html'));
  });

  app.get('/health/live', (_req, res) => {
    res.status(200).json({ ok: true, service: 'wa-backend' });
  });

  const sessionManager = new SessionManager({
    defaultSessionId: env.defaultSessionId,
    defaultTenantId: env.defaultTenantId ?? null,
    defaultAuthFolder: env.authFolder,
    sessionsRootFolder: env.sessionsRootFolder,
    onMessage: async (session, msg) => {
      try {
        const handleIncoming = new HandleIncomingMessageUseCase(session.gateway, {
          sessionId: session.sessionId,
          tenantId: session.tenantId,
        });
        await handleIncoming.execute(msg);
      } catch (err) {
        logger.error('Error processing incoming message', {
          sessionId: session.sessionId,
          error: String(err),
        });
      }
    },
  });

  await bootstrapTenantBackendRoutes();
  await sessionManager.hydrateFromRegistry();
  sessionManager.registerSession({
    sessionId: env.defaultSessionId,
    tenantId: env.defaultTenantId ?? null,
    authFolder: env.authFolder,
  });

  app.use(createRoutes(sessionManager));

  const server = http.createServer(app);
  const io = new IOServer(server, {
    cors: {
      origin: allowedOrigins.length > 0 ? allowedOrigins : false,
      credentials: true,
    },
  });
  registerDashboardGateway(io, sessionManager);

  const supervisor = new SessionSupervisor();
  sessionManager.onSessionRegistered((session) => supervisor.bind(session));
  for (const item of sessionManager.listSessions()) {
    supervisor.bind(sessionManager.getSession(item.sessionId));
  }

  await sessionManager.startSession(env.defaultSessionId);

  app.get('/health/ready', (_req, res) => {
    const defaultSessionHealth = sessionManager.getSessionHealth(env.defaultSessionId);
    const ready = defaultSessionHealth.started && defaultSessionHealth.phase === 'CONNECTED';
    res.status(ready ? 200 : 503).json({
      ok: ready,
      service: 'wa-backend',
      defaultSession: {
        ...defaultSessionHealth,
        backendUrl: resolveTenantBackendUrl(defaultSessionHealth.tenantId),
      },
      sessions: sessionManager.listSessions().map((session) => ({
        ...session,
        backendUrl: resolveTenantBackendUrl(session.tenantId),
      })),
      sessionDiagnostics: supervisor.getDiagnostics(),
    });
  });

  app.get('/health', (_req, res) => {
    const defaultSessionHealth = sessionManager.getSessionHealth(env.defaultSessionId);
    const ready = defaultSessionHealth.started && defaultSessionHealth.phase === 'CONNECTED';
    res.status(ready ? 200 : 503).json({
      ok: ready,
      service: 'wa-backend',
      defaultSession: {
        ...defaultSessionHealth,
        backendUrl: resolveTenantBackendUrl(defaultSessionHealth.tenantId),
      },
    });
  });

  app.get('/health/wa', (_req, res) => {
    const defaultSessionHealth = sessionManager.getSessionHealth(env.defaultSessionId);
    res.status(200).json({
      ok: true,
      defaultSession: {
        ...defaultSessionHealth,
        backendUrl: resolveTenantBackendUrl(defaultSessionHealth.tenantId),
      },
      sessions: sessionManager.listSessions().map((session) => ({
        ...session,
        backendUrl: resolveTenantBackendUrl(session.tenantId),
      })),
      sessionDiagnostics: supervisor.getDiagnostics(),
    });
  });

  server.listen(env.port, '0.0.0.0', () => {
    logger.info('WA backend escuchando', { port: env.port });
  });
}

bootstrap().catch((err) => {
  logger.error('Error crítico al iniciar wa-backend', { error: String(err) });
  process.exit(1);
});
