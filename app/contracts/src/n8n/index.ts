import { z } from 'zod';

// ─── Enums compartidos ───────────────────────────────────────────────────────

const ObjectTypeSchema   = z.enum(['PAGE', 'INSTAGRAM', 'WHATSAPP']);
const ThreadStatusSchema = z.enum(['OPEN', 'PAUSED', 'ARCHIVED', 'CLOSED']);
const AttentionModeSchema= z.enum(['N8N', 'HUMAN', 'SYSTEM', 'PAUSED']);
const OfferDecisionSchema= z.enum(['acepta', 'objeta', 'rechaza', 'indefinido']);
const OfferTipoSchema    = z.enum(['alta', 'portabilidad']);

// ─── N8N → Nest: POST /actor/msg-delegation/complete ────────────────────────

export const N8nMsgDelegationCompleteSchema = z.object({
  externalEventId: z.string().min(1).max(255),
  actorExternalId: z.string().min(1).max(255),
  hasSignal:       z.boolean().optional(),
  signalType:      z.string().max(100).optional(),
  metadata:        z.record(z.string(), z.unknown()).optional(),
});

export type N8nMsgDelegationComplete = z.infer<typeof N8nMsgDelegationCompleteSchema>;

// ─── N8N → Nest: POST /actor/msg-delegation/failed ──────────────────────────

export const N8nMsgDelegationFailedSchema = z.object({
  externalEventId: z.string().min(1).max(255),
  actorExternalId: z.string().min(1).max(255),
  reason:          z.string().max(500).optional(),
  metadata:        z.record(z.string(), z.unknown()).optional(),
});

export type N8nMsgDelegationFailed = z.infer<typeof N8nMsgDelegationFailedSchema>;

// ─── N8N → Nest: POST /meta-inbox/n8n/resolve-thread ────────────────────────

export const N8nResolveThreadSchema = z.object({
  actorExternalId: z.string().min(1).max(255),
  objectType:      ObjectTypeSchema,
  includeClosed:   z.boolean().optional(),
});

export type N8nResolveThread = z.infer<typeof N8nResolveThreadSchema>;

// ─── N8N → Nest: PATCH /meta-inbox/n8n/thread-control ───────────────────────

export const N8nThreadControlSchema = z.object({
  sessionId:       z.string().max(255).optional(),
  actorExternalId: z.string().min(1).max(255).optional(),
  objectType:      ObjectTypeSchema.optional(),
  threadStatus:    ThreadStatusSchema.optional(),
  attentionMode:   AttentionModeSchema.optional(),
  threadStage:     z.string().max(64).optional(),
  stageControl:    z.record(z.string(), z.unknown()).optional(),
});

export type N8nThreadControl = z.infer<typeof N8nThreadControlSchema>;

// ─── N8N/RAG → Nest: PATCH /meta-inbox/n8n/contact ─────────────────────────

export const N8nContactUpsertSchema = z.object({
  sessionId:       z.string().max(255).optional(),
  actorExternalId: z.string().min(1).max(255).optional(),
  objectType:      ObjectTypeSchema.optional(),
  displayName:     z.string().max(120).optional(),
  firstName:       z.string().max(120).optional(),
  lastName:        z.string().max(120).optional(),
  phone:           z.string().min(1).max(50).optional(),
  rut:             z.string().max(20).optional(),
  address:         z.string().max(250).optional(),
  email:           z.string().email().max(200).optional(),
  notes:           z.string().max(2000).optional(),
  city:            z.string().max(120).optional(),
  region:          z.string().max(120).optional(),
});

export type N8nContactUpsert = z.infer<typeof N8nContactUpsertSchema>;

// ─── N8N → Nest: POST /meta-inbox/n8n/send-thread-message ───────────────────

export const N8nSendThreadMessageSchema = z.object({
  sessionId:       z.string().max(255).optional(),
  actorExternalId: z.string().min(1).max(255).optional(),
  objectType:      ObjectTypeSchema.optional(),
  senderType:      z.enum(['HUMAN', 'N8N', 'SYSTEM']).optional(),
  text:            z.string().min(1).max(4000).optional(),
  mediaUrl:        z.string().min(1).max(4000).optional(),
  mediaType:       z.enum(['image', 'audio', 'document', 'video']).optional(),
  caption:         z.string().max(4000).optional(),
  fileName:        z.string().max(255).optional(),
  mimeType:        z.string().max(255).optional(),
});

export type N8nSendThreadMessage = z.infer<typeof N8nSendThreadMessageSchema>;

// ─── N8N/RAG → Nest: POST /meta-inbox/n8n/offer-events ─────────────────────

export const N8nOfferEventCreateSchema = z.object({
  sessionId:   z.string().min(1).max(255),
  stageActual: z.string().min(1).max(64),
  tipo:        OfferTipoSchema,
  codigo:      z.string().min(1).max(120),
  decision:    OfferDecisionSchema.optional(),
});

export type N8nOfferEventCreate = z.infer<typeof N8nOfferEventCreateSchema>;

// ─── N8N/RAG → Nest: PATCH /meta-inbox/n8n/offer-events/:id ─────────────────

export const N8nOfferEventUpdateSchema = z.object({
  sessionId:   z.string().min(1).max(255).optional(),
  stageActual: z.string().min(1).max(64).optional(),
  tipo:        OfferTipoSchema.optional(),
  codigo:      z.string().min(1).max(120).optional(),
  decision:    OfferDecisionSchema.optional(),
});

export type N8nOfferEventUpdate = z.infer<typeof N8nOfferEventUpdateSchema>;

// ─── RAG → Nest: POST /meta-inbox/n8n/offer-events/context ──────────────────

export const N8nOfferContextSchema = z.object({
  sessionId:      z.string().min(1).max(255),
  stageActual:    z.string().min(1).max(64).optional(),
  modo:           z.enum(['alta', 'portabilidad', 'portabilidad_postpago']).optional(),
  decision:       OfferDecisionSchema.optional(),
  currentOfferId: z.string().min(1).max(120).optional(),
  currentCodigo:  z.string().min(1).max(120).optional(),
  lineas:         z.number().int().min(1).max(5).optional(),
});

export type N8nOfferContext = z.infer<typeof N8nOfferContextSchema>;

// ─── N8N/RAG → Nest: GET /meta-inbox/n8n/offer-events (query) ───────────────

export const N8nOfferEventQuerySchema = z.object({
  sessionId:   z.string().min(1).max(255).optional(),
  codigo:      z.string().min(1).max(120).optional(),
  decision:    OfferDecisionSchema.optional(),
  stageActual: z.string().min(1).max(64).optional(),
  tipo:        OfferTipoSchema.optional(),
});

export type N8nOfferEventQuery = z.infer<typeof N8nOfferEventQuerySchema>;

// ─── N8N → Nest: PATCH /social-postings/n8n/:id/resultado ───────────────────

export const N8nPosteoResultadoSchema = z.object({
  estado:  z.enum(['publicado', 'error']),
  id_post: z.string().optional(),
  raw:     z.record(z.string(), z.unknown()).optional(),
});

export type N8nPosteoResultado = z.infer<typeof N8nPosteoResultadoSchema>;

// ─── Nest → N8N: POST N8N_MSG_DELEGATION_WEBHOOK_URL ────────────────────────
// Shape que Nest envía a N8N al procesar un job de delegación de mensaje.

export const N8nDelegationWebhookPayloadSchema = z.object({
  externalEventId: z.string().min(1).max(255),
  actorExternalId: z.string().min(1).max(255),
  provider:        z.string(),
  objectType:      z.string(),
  occurredAt:      z.string(),
  payload:         z.record(z.string(), z.unknown()),
  jobTrace: z.object({
    queueName:     z.string(),
    jobId:         z.string(),
    jobName:       z.string(),
    createdAtMs:   z.number(),
    processedAtMs: z.number(),
    attemptsMade:  z.number(),
    maxAttempts:   z.number().nullable(),
  }),
  callbacks: z.object({
    completeUrl: z.string().optional(),
    failedUrl:   z.string().optional(),
  }),
});

export type N8nDelegationWebhookPayload = z.infer<typeof N8nDelegationWebhookPayloadSchema>;
