import { z } from 'zod';
import { NotifyBaseSchema } from '../shared/base';

// ── /notify/cambio-estado → evento 'estadoActualizado' ──────────────────────
export const NotifyCambioEstadoSchema = NotifyBaseSchema.extend({
  clienteId: z.string().min(1),
  estadoActual: z.number().int(),
  etiquetaActual: z.string().min(1),
});
export type NotifyCambioEstado = z.infer<typeof NotifyCambioEstadoSchema>;

// ── /notify/cliente-creado → evento 'clienteCreado' ─────────────────────────
export const NotifyClienteCreadoSchema = NotifyBaseSchema.extend({
  clienteId: z.string().min(1),
  tipoId: z.string().min(1),
  nombre: z.string().min(1),
  fotoPerfil: z.string().url().optional(),
});
export type NotifyClienteCreado = z.infer<typeof NotifyClienteCreadoSchema>;

// ── /notify/proceso-creado → evento 'procesoCreado' ─────────────────────────
export const NotifyProcesoCreadoSchema = NotifyBaseSchema.extend({
  clienteId: z.string().min(1),
  procesoId: z.string().min(1),
});
export type NotifyProcesoCreado = z.infer<typeof NotifyProcesoCreadoSchema>;

// ── /notify/cambio-intervencion → evento 'intervencionCambiada' ─────────────
export const NotifyCambioIntervencionSchema = NotifyBaseSchema.extend({
  clienteId: z.string().min(1),
  intervenida: z.boolean(),
});
export type NotifyCambioIntervencion = z.infer<typeof NotifyCambioIntervencionSchema>;

// ── /notify/proceso-cerrado → evento 'procesoCerrado' ───────────────────────
export const NotifyProcesoCerradoSchema = NotifyBaseSchema.extend({
  clienteId: z.string().min(1),
  procesoId: z.string().min(1),
});
export type NotifyProcesoCerrado = z.infer<typeof NotifyProcesoCerradoSchema>;

// ── /notify/refrescar-clientes → evento 'refrescarClientes' ─────────────────
export const NotifyRefrescarClientesSchema = NotifyBaseSchema.extend({
  clienteId: z.string().min(1),
});
export type NotifyRefrescarClientes = z.infer<typeof NotifyRefrescarClientesSchema>;

// ── /notify/globito → evento 'nuevoMensajeGlobito' ──────────────────────────
export const NotifyGlobitoSchema = NotifyBaseSchema.extend({
  actorExternalId: z.string().min(1),
  contenido: z.string().optional(),
  fecha_envio: z.string().optional(),
  phone: z.string().optional(),
});
export type NotifyGlobito = z.infer<typeof NotifyGlobitoSchema>;

// ── /notify/fca/mqtt-status → evento 'fcaMqttStatus' ────────────────────────
export const NotifyFcaMqttStatusSchema = NotifyBaseSchema.extend({
  sessionKey: z.string().min(1).optional(),
  mqtt_connected: z.boolean(),
  event: z.enum(['connected', 'disconnected', 'cycling']),
  fb_user_id: z.string().nullable().optional(),
  fb_user_name: z.string().nullable().optional(),
});
export type NotifyFcaMqttStatus = z.infer<typeof NotifyFcaMqttStatusSchema>;

// ── /notify/meta-inbox/message-new → evento 'metaInboxMessageNew' ───────────
// Payload libre — se tipará en Etapa 4 (Nest ↔ Meta)
export const NotifyMetaInboxMessageNewSchema = NotifyBaseSchema.passthrough();
export type NotifyMetaInboxMessageNew = z.infer<typeof NotifyMetaInboxMessageNewSchema>;

// ── /notify/meta-inbox/thread-upsert → evento 'metaInboxThreadUpsert' ───────
// Payload libre — se tipará en Etapa 4 (Nest ↔ Meta)
export const NotifyMetaInboxThreadUpsertSchema = NotifyBaseSchema.passthrough();
export type NotifyMetaInboxThreadUpsert = z.infer<typeof NotifyMetaInboxThreadUpsertSchema>;
