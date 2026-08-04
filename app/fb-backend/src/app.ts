import express, { type Express } from 'express';
import { createHash, timingSafeEqual } from 'crypto';
import { logger } from './logger';
import { requestIdMiddleware } from './request-id.middleware';

function safeCompare(a: string, b: string): boolean {
  const ha = createHash('sha256').update(a).digest();
  const hb = createHash('sha256').update(b).digest();
  return timingSafeEqual(ha, hb);
}

type Gateway = {
  isConnected(): boolean;
  sendMessage(sessionKey: string, threadID: string, text: string): Promise<unknown>;
};

export function createApp(
  gateway: Gateway,
  internalToken: string,
): Express {
  const app = express();
  app.use(express.json({ limit: '10mb' }));
  app.use(requestIdMiddleware);

  app.get('/health/live', (_req, res) => {
    res.json({ ok: true, service: 'fb-backend' });
  });

  app.get('/health/ready', (_req, res) => {
    const wsConnected = gateway.isConnected();
    res.status(wsConnected ? 200 : 503).json({
      ok: wsConnected,
      service: 'fb-backend',
      wsConnected,
    });
  });

  app.get('/health', (_req, res) => {
    const wsConnected = gateway.isConnected();
    res.status(wsConnected ? 200 : 503).json({
      ok: wsConnected,
      service: 'fb-backend',
      wsConnected,
    });
  });

  app.post('/enviar-mensaje', async (req, res) => {
    const token = req.headers['x-internal-token'];
    if (!token || !safeCompare(String(token), internalToken)) {
      res.status(403).json({ error: 'Token inválido' });
      return;
    }

    const { sessionKey, threadID, text } = req.body as {
      sessionKey?: string;
      threadID?: string;
      text?: string;
    };
    if (!sessionKey || !threadID || !text) {
      res
        .status(400)
        .json({ error: 'sessionKey, threadID y text son requeridos' });
      return;
    }

    try {
      const result = await gateway.sendMessage(sessionKey, threadID, text);
      res.json({ ok: true, result });
    } catch (err) {
      const e = err as { message: string };
      logger.error('Error enviando mensaje', { message: e.message });
      res.status(503).json({ error: e.message });
    }
  });

  app.post('/enviar-adjunto', (req, res) => {
    const token = req.headers['x-internal-token'];
    if (!token || !safeCompare(String(token), internalToken)) {
      res.status(403).json({ error: 'Token inválido' });
      return;
    }
    res.status(501).json({
      error: 'Envío de adjuntos no disponible en el transporte Go actual',
    });
  });

  return app;
}
