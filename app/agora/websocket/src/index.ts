import { createServer } from 'http';
import express from 'express';
import cors from 'cors';
import { Server, Socket } from 'socket.io';
import { handleSocketConnection, getEstadoBot } from './socketManager.js';
import { socketAuthMiddleware } from './socketAuth.js';
import { logger } from './logger.js';
import { requestIdMiddleware } from './requestIdMiddleware.js';
import { setIOInstance } from './ws.js';
import { apiKeyAuthMiddleware } from './apiKeyAuthMiddleware.js';
import { buildTenantDashboardRoom, normalizeTenantId } from './roomNames.js';
import { registerNotifyRoutes } from './notifyRoutes.js';

const PORT = process.env.PORT || 5050;

const allowedOrigins = (process.env.CORS_ALLOWED_ORIGINS || 'http://localhost:5173,http://127.0.0.1:5173')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

function corsOrigin(
  origin: string | undefined,
  callback: (err: Error | null, allow?: boolean) => void,
): void {
  if (!origin) return callback(null, true);
  if (allowedOrigins.indexOf(origin) !== -1) {
    callback(null, true);
  } else {
    callback(new Error('No permitido por CORS'));
  }
}

const app = express();

app.use(
  cors({
    origin: corsOrigin,
    methods: ['GET', 'POST', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'x-api-key'],
    credentials: true,
  }),
);

app.use(express.json());
app.use(requestIdMiddleware);

const httpServer = createServer(app);

const io = new Server(httpServer, {
  cors: { origin: corsOrigin, methods: ['GET', 'POST'], credentials: true },
});

setIOInstance(io);

// Reject unauthorized clients at handshake — before WebSocket upgrade completes.
io.use(socketAuthMiddleware);

io.on('connection', (socket: Socket) => {
  handleSocketConnection(socket, io);
});

const emitToTenantDashboard = (event: string, payload: Record<string, unknown>) => {
  const tenantId = normalizeTenantId(
    typeof payload.tenantId === 'string' ? payload.tenantId : undefined,
  );
  if (
    process.env.WS_META_INBOX_DEBUG === 'true' &&
    (event === 'metaInboxMessageNew' || event === 'metaInboxThreadUpsert')
  ) {
    logger.debug('DEBUG-metaInboxSocketEmit', {
      event,
      tenantId,
      room: buildTenantDashboardRoom(tenantId),
      sessionId: typeof payload.sessionId === 'string' ? payload.sessionId : null,
      externalEventId:
        typeof payload.externalEventId === 'string'
          ? payload.externalEventId
          : null,
      messageExternalId:
        typeof payload.messageExternalId === 'string'
          ? payload.messageExternalId
          : null,
    });
  }
  io.to(buildTenantDashboardRoom(tenantId)).emit(event, { ...payload, tenantId });
};

app.get('/estado-bot', (_req, res) => {
  res.json({ conectado: getEstadoBot() });
});

const emitCount = () => io.engine.clientsCount;

app.get('/health/live', (_req, res) => {
  res.status(200).json({ ok: true, service: 'websocket' });
});

app.get('/health/ready', (_req, res) => {
  res.status(200).json({
    ok: true,
    service: 'websocket',
    connectedClients: emitCount(),
  });
});

app.get('/health', (_req, res) => {
  res.status(200).json({
    ok: true,
    service: 'websocket',
    connectedClients: emitCount(),
  });
});

registerNotifyRoutes(app, emitToTenantDashboard);

httpServer.listen(PORT, () => {
  logger.info('WebSocket escuchando', { port: PORT });
});
