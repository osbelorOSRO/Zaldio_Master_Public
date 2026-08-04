import { z } from 'zod';

// ─── wa-backend → Nest: POST /internal/baileys/events ───────────────────────

export const BaileysIngressEnvelopeSchema = z.object({
  sessionId:       z.string().max(255).optional(),
  tenantId:        z.string().max(255).nullable().optional(),
  externalEventId: z.string().min(1).max(255),
  actorExternalId: z.string().min(1).max(255),
  provider:        z.literal('BAILEYS'),
  objectType:      z.literal('WHATSAPP'),
  pipeline:        z.literal('MESSAGES'),
  eventType:       z.enum(['messaging.message', 'messaging.reaction', 'messaging.unsupported']),
  occurredAt:      z.string().min(1),
  receivedAt:      z.string().min(1).optional(),
  payload:         z.record(z.string(), z.unknown()),
});

export type BaileysIngressEnvelope = z.infer<typeof BaileysIngressEnvelopeSchema>;

// ─── Nest → wa-backend: POST /api/enviar-mensaje ────────────────────────────

const WaContenidoTextSchema     = z.object({ text: z.string() });
const WaContenidoImageSchema    = z.object({ image: z.object({ url: z.string() }), caption: z.string().optional() });
const WaContenidoAudioSchema    = z.object({ audio: z.object({ url: z.string() }), mimetype: z.string(), ptt: z.boolean() });
const WaContenidoDocumentSchema = z.object({ document: z.object({ url: z.string() }), mimetype: z.string(), fileName: z.string().optional(), caption: z.string().optional() });
const WaContenidoVideoSchema    = z.object({ video: z.object({ url: z.string() }), caption: z.string().optional() });
const WaContenidoStickerSchema  = z.object({ sticker: z.object({ url: z.string() }) });

export const WaSendMessageSchema = z.object({
  destino:   z.string().min(1),
  tipo:      z.enum(['text', 'image', 'audio', 'document', 'video', 'sticker']),
  tipoId:    z.enum(['jid', 'lid']),
  contenido: z.union([
    WaContenidoTextSchema,
    WaContenidoImageSchema,
    WaContenidoAudioSchema,
    WaContenidoDocumentSchema,
    WaContenidoVideoSchema,
    WaContenidoStickerSchema,
  ]),
});

export type WaSendMessage = z.infer<typeof WaSendMessageSchema>;

// ─── Nest → wa-backend: POST /api/block-status ──────────────────────────────

export const WaBlockStatusSchema = z.object({
  action: z.enum(['block', 'unblock']),
  phone:  z.string().nullable().optional(),
  jid:    z.string().nullable().optional(),
  pnJid:  z.string().nullable().optional(),
  lidJid: z.string().nullable().optional(),
});

export type WaBlockStatus = z.infer<typeof WaBlockStatusSchema>;
