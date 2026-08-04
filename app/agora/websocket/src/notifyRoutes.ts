import type { Express } from 'express';
import { apiKeyAuthMiddleware } from './apiKeyAuthMiddleware.js';
import {
  NotifyCambioEstadoSchema,
  NotifyClienteCreadoSchema,
  NotifyProcesoCreadoSchema,
  NotifyCambioIntervencionSchema,
  NotifyProcesoCerradoSchema,
  NotifyRefrescarClientesSchema,
  NotifyGlobitoSchema,
  NotifyFcaMqttStatusSchema,
  NotifyMetaInboxMessageNewSchema,
  NotifyMetaInboxThreadUpsertSchema,
} from '@agora/contracts/websocket';

type SafeParser = {
  safeParse(data: unknown): { success: boolean; data?: unknown; error?: { flatten(): unknown } };
};

type Emitter = (event: string, payload: Record<string, unknown>) => void;

const notifyRouteDefinitions: Array<{ path: string; schema: SafeParser; event: string }> = [
  { path: '/notify/cambio-estado',           schema: NotifyCambioEstadoSchema,        event: 'estadoActualizado' },
  { path: '/notify/cliente-creado',          schema: NotifyClienteCreadoSchema,        event: 'clienteCreado' },
  { path: '/notify/proceso-creado',          schema: NotifyProcesoCreadoSchema,        event: 'procesoCreado' },
  { path: '/notify/cambio-intervencion',     schema: NotifyCambioIntervencionSchema,   event: 'intervencionCambiada' },
  { path: '/notify/proceso-cerrado',         schema: NotifyProcesoCerradoSchema,       event: 'procesoCerrado' },
  { path: '/notify/refrescar-clientes',      schema: NotifyRefrescarClientesSchema,    event: 'refrescarClientes' },
  { path: '/notify/globito',                 schema: NotifyGlobitoSchema,              event: 'nuevoMensajeGlobito' },
  { path: '/notify/fca/mqtt-status',         schema: NotifyFcaMqttStatusSchema,        event: 'fcaMqttStatus' },
  { path: '/notify/meta-inbox/message-new',  schema: NotifyMetaInboxMessageNewSchema,  event: 'metaInboxMessageNew' },
  { path: '/notify/meta-inbox/thread-upsert',schema: NotifyMetaInboxThreadUpsertSchema,event: 'metaInboxThreadUpsert' },
];

const isMetaInboxDebugEnabled = (): boolean =>
  process.env.WS_META_INBOX_DEBUG === 'true';

export function registerNotifyRoutes(app: Express, emit: Emitter): void {
  for (const { path, schema, event } of notifyRouteDefinitions) {
    app.post(path, apiKeyAuthMiddleware, (req, res) => {
      const result = schema.safeParse(req.body);
      if (!result.success) {
        res.status(400).json({ error: result.error!.flatten() });
        return;
      }
      if (
        isMetaInboxDebugEnabled() &&
        (event === 'metaInboxMessageNew' || event === 'metaInboxThreadUpsert')
      ) {
        const body = result.data as Record<string, unknown>;
        console.debug(
          `[DEBUG-metaInboxSocketRoute] ${event} ${JSON.stringify({
            tenantId:
              typeof body.tenantId === 'string' ? body.tenantId : null,
            sessionId:
              typeof body.sessionId === 'string' ? body.sessionId : null,
            externalEventId:
              typeof body.externalEventId === 'string'
                ? body.externalEventId
                : null,
            messageExternalId:
              typeof body.messageExternalId === 'string'
                ? body.messageExternalId
                : null,
          })}`,
        );
      }
      emit(event, result.data as Record<string, unknown>);
      res.status(200).json({ success: true });
    });
  }
}
