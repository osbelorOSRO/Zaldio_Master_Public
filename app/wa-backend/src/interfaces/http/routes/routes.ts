// src/interfaces/http/routes.ts

import { Router } from 'express';
import { authMiddleware } from '../../../infrastructure/http/middleware/auth.middleware.js';
import { MessageController } from '../controllers/message.controller.js';
import { SendMessageUseCase } from '../../../application/use-cases/send-message.usecase.js';
import { SendMediaUseCase } from '../../../application/use-cases/send-media.usecase.js';
import { SessionManager } from '../../../application/session-manager.js';
import {
  loadTenantBackendRoutes,
  upsertTenantBackendRoute,
  resolveTenantBackendUrl,
  isAllowedBackendUrl,
} from '../../../infrastructure/config/tenant-backend-routing.repository.js';

export function createRoutes(sessionManager: SessionManager) {
  const router = Router();
  const getSessionParam = (value: string | string[] | undefined): string =>
    Array.isArray(value) ? String(value[0] || '') : String(value || '');

  const sendMessageUseCase = new SendMessageUseCase(sessionManager);
  const sendMediaUseCase = new SendMediaUseCase(sessionManager);

  const controller = new MessageController(
    sendMessageUseCase,
    sendMediaUseCase,
    sessionManager,
  );

  router.post(
    '/api/enviar-mensaje',
    authMiddleware,
    controller.enviarMensaje.bind(controller)
  );

  router.post(
    '/api/block-status',
    authMiddleware,
    controller.updateBlockStatus.bind(controller)
  );

  router.get('/sessions', authMiddleware, (_req, res) => {
    res.status(200).json({
      items: sessionManager.listSessions().map((session) => ({
        ...session,
        backendUrl: resolveTenantBackendUrl(session.tenantId),
      })),
    });
  });

  router.get('/tenant-backends', authMiddleware, (_req, res) => {
    res.status(200).json({ items: loadTenantBackendRoutes() });
  });

  router.put('/tenant-backends/:tenantId', authMiddleware, (req, res, next) => {
    try {
      const tenantId = getSessionParam(req.params.tenantId).trim();
      const body = req.body as Record<string, unknown>;
      const backendUrl =
        typeof body.backendUrl === 'string' && body.backendUrl.trim()
          ? body.backendUrl.trim()
          : '';

      if (!tenantId) {
        return res.status(400).json({ error: 'tenantId requerido' });
      }
      if (!backendUrl) {
        return res.status(400).json({ error: 'backendUrl requerido' });
      }
      if (!isAllowedBackendUrl(backendUrl)) {
        return res.status(400).json({ error: 'backendUrl no permitido' });
      }

      const record = upsertTenantBackendRoute({ tenantId, backendUrl });
      res.status(200).json(record);
    } catch (error) {
      next(error);
    }
  });

  router.post('/sessions', authMiddleware, async (req, res, next) => {
    try {
      const body = req.body as Record<string, unknown>;
      const sessionId =
        typeof body.sessionId === 'string' ? body.sessionId.trim() : '';
      if (!sessionId) {
        return res.status(400).json({ error: 'sessionId requerido' });
      }

      const tenantId =
        typeof body.tenantId === 'string' && body.tenantId.trim()
          ? body.tenantId.trim()
          : null;
      const authFolder =
        typeof body.authFolder === 'string' && body.authFolder.trim()
          ? body.authFolder.trim()
          : undefined;
      const backendUrl =
        typeof body.backendUrl === 'string' && body.backendUrl.trim()
          ? body.backendUrl.trim()
          : undefined;
      const start = body.start !== false;

      if (backendUrl && !isAllowedBackendUrl(backendUrl)) {
        return res.status(400).json({ error: 'backendUrl no permitido' });
      }

      if (tenantId && backendUrl) {
        upsertTenantBackendRoute({ tenantId, backendUrl });
      }

      const session = await sessionManager.createSession({
        sessionId,
        tenantId,
        authFolder,
        start,
      });

      res.status(201).json({
        sessionId: session.sessionId,
        tenantId: session.tenantId,
        authFolder: session.authFolder,
        backendUrl: resolveTenantBackendUrl(session.tenantId),
        started: session.started,
      });
    } catch (error) {
      next(error);
    }
  });

  router.post('/sessions/:sessionId/start', authMiddleware, async (req, res, next) => {
    try {
      const session = await sessionManager.startSession(getSessionParam(req.params.sessionId));
      res.status(200).json({
        sessionId: session.sessionId,
        started: session.started,
        phase: session.gateway.getPhase(),
      });
    } catch (error) {
      next(error);
    }
  });

  router.post('/sessions/:sessionId/restart', authMiddleware, async (req, res, next) => {
    try {
      const body = req.body as Record<string, unknown>;
      const session = await sessionManager.restartSession(getSessionParam(req.params.sessionId), {
        refreshAuthState: body.refreshAuthState === true,
        resetAuth: body.resetAuth === true,
        resetAppStateSync: body.resetAppStateSync === true,
      });
      res.status(200).json({
        sessionId: session.sessionId,
        started: session.started,
        phase: session.gateway.getPhase(),
      });
    } catch (error) {
      next(error);
    }
  });

  router.post('/sessions/:sessionId/logout', authMiddleware, async (req, res, next) => {
    try {
      const session = await sessionManager.logoutSession(getSessionParam(req.params.sessionId));
      res.status(200).json({
        sessionId: session.sessionId,
        phase: session.gateway.getPhase(),
      });
    } catch (error) {
      next(error);
    }
  });

  router.delete('/sessions/:sessionId', authMiddleware, async (req, res, next) => {
    try {
      const sessionId = getSessionParam(req.params.sessionId);
      await sessionManager.deleteSession(sessionId);
      res.status(200).json({
        sessionId,
        deleted: true,
      });
    } catch (error) {
      next(error);
    }
  });

  router.get('/sessions/:sessionId/health', authMiddleware, (req, res, next) => {
    try {
      const health = sessionManager.getSessionHealth(getSessionParam(req.params.sessionId));
      res.status(200).json({
        ...health,
        backendUrl: resolveTenantBackendUrl(health.tenantId),
      });
    } catch (error) {
      next(error);
    }
  });

  return router;
}
