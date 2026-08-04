import { z } from 'zod';

// ─── fb-backend → Nest: POST /internal/fca/events ───────────────────────────

export const FcaIngressEnvelopeSchema = z.object({
  externalEventId: z.string().min(1).max(255),
  actorExternalId: z.string().min(1).max(255),
  provider:        z.literal('FCA'),
  objectType:      z.literal('FACEBOOK'),
  pipeline:        z.literal('MESSAGES'),
  eventType:       z.enum(['messaging.message', 'messaging.reaction', 'messaging.unsupported']),
  occurredAt:      z.string().min(1),
  receivedAt:      z.string().min(1).optional(),
  sessionKey:      z.string().min(1).optional(),
  payload:         z.record(z.string(), z.unknown()),
});

export type FcaIngressEnvelope = z.infer<typeof FcaIngressEnvelopeSchema>;

// ─── fb-backend/fb-go → Nest: POST /internal/fca/status ────────────────────

export const FcaStatusUpdateSchema = z.object({
  sessionKey:      z.string().min(1).optional(),
  fb_user_id:      z.string().optional(),
  fb_user_name:    z.string().optional(),
  mqtt_connected:  z.boolean().optional(),
  mqtt_event:      z.enum(['connected', 'disconnected', 'cycling']).optional(),
});

export type FcaStatusUpdate = z.infer<typeof FcaStatusUpdateSchema>;

// ─── Nest GET /internal/fca/config → response (deprecado, ver FcaSessionsResponseSchema) ──

export const FcaConfigResponseSchema = z.object({
  app_state:      z.string().nullable(),
  enabled:        z.string(),
  fb_backend_url: z.string().nullable(),
});

export type FcaConfigResponse = z.infer<typeof FcaConfigResponseSchema>;

// ─── Nest GET /internal/fca/sessions → response ─────────────────────────────
// fb-go arranca un facebookClient por cada sesión enabled=true de esta lista.

export const FcaSessionConfigSchema = z.object({
  sessionKey:   z.string().min(1),
  displayName:  z.string().nullable().optional(),
  enabled:      z.boolean(),
  appState:     z.string().nullable(),
});

export type FcaSessionConfig = z.infer<typeof FcaSessionConfigSchema>;

export const FcaSessionsResponseSchema = z.array(FcaSessionConfigSchema);

export type FcaSessionsResponse = z.infer<typeof FcaSessionsResponseSchema>;

// ─── Nest → fb-backend: POST /enviar-mensaje ────────────────────────────────

export const FcaSendMessageSchema = z.object({
  sessionKey: z.string().min(1),
  threadID:   z.string().min(1),
  text:       z.string(),
});

export type FcaSendMessage = z.infer<typeof FcaSendMessageSchema>;

// ─── Nest → fb-backend: POST /enviar-adjunto ────────────────────────────────

export const FcaSendAttachmentSchema = z.object({
  sessionKey: z.string().min(1),
  threadID:   z.string().min(1),
  mediaUrl:   z.string().min(1),
  caption:    z.string().optional(),
});

export type FcaSendAttachment = z.infer<typeof FcaSendAttachmentSchema>;

// ─── fb-go WebSocket → fb-backend: evento entrante de Facebook ───────────────
// (fb-go es Go, no consume este schema directamente — sirve como documentación)

export const FcaGoIncomingEventSchema = z.object({
  sessionKey:         z.string(),
  threadID:           z.string(),
  senderID:           z.string(),
  message:            z.string(),
  isMarketplace:      z.boolean(),
  listingID:          z.string().optional(),
  listingTitle:       z.string().optional(),
  listingSubtitle:    z.string().optional(),
  listingUrl:         z.string().optional(),
  listingImageUrl:    z.string().optional(),
  listingDescription: z.string().optional(),
  timestamp:          z.number(),
});

export type FcaGoIncomingEvent = z.infer<typeof FcaGoIncomingEventSchema>;
