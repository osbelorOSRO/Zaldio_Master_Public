import { z } from 'zod';

// ─── Meta Platform → Nest: POST /webhooks/meta ───────────────────────────────
// IMPORTANTE: No usar estos schemas para validación en el endpoint receptor.
// Meta reintenta si el webhook no responde 200 inmediatamente. Agregar validación
// al body del endpoint puede bloquear la conexión. Usar solo para tipado estático.

export const MetaAttachmentSchema = z.object({
  type:    z.string().optional(),
  payload: z.object({ url: z.string().optional() }).optional(),
});

export type MetaAttachment = z.infer<typeof MetaAttachmentSchema>;

export const MetaMessagingEventSchema = z.object({
  sender:    z.object({ id: z.string() }),
  recipient: z.object({ id: z.string() }),
  timestamp: z.number(),
  message: z.object({
    mid:         z.string().optional(),
    text:        z.string().optional(),
    is_echo:     z.boolean().optional(),
    app_id:      z.number().optional(),
    attachments: z.array(MetaAttachmentSchema).optional(),
  }).optional(),
  delivery: z.object({
    watermark: z.number(),
    mids:      z.array(z.string()).optional(),
    seq:       z.number().optional(),
  }).optional(),
  read:    z.object({ watermark: z.number(), seq: z.number().optional() }).optional(),
  postback: z.object({ payload: z.string().optional(), title: z.string().optional() }).optional(),
  reaction: z.object({ mid: z.string().optional(), action: z.string().optional(), emoji: z.string().optional() }).optional(),
  referral:                z.record(z.string(), z.unknown()).optional(),
  optin:                   z.record(z.string(), z.unknown()).optional(),
  pass_thread_control:     z.record(z.string(), z.unknown()).optional(),
  take_thread_control:     z.record(z.string(), z.unknown()).optional(),
  request_thread_control:  z.record(z.string(), z.unknown()).optional(),
}).passthrough(); // Meta puede agregar campos nuevos en cualquier momento

export type MetaMessagingEvent = z.infer<typeof MetaMessagingEventSchema>;

export const MetaChangeEventSchema = z.object({
  field: z.string(),
  value: z.object({
    sender_id:    z.string().optional(),
    from:         z.object({ id: z.string().optional() }).optional(),
    created_time: z.union([z.number(), z.string()]).optional(),
  }).passthrough(),
});

export type MetaChangeEvent = z.infer<typeof MetaChangeEventSchema>;

export const MetaWebhookEntrySchema = z.object({
  id:        z.string(),
  time:      z.number().optional(),
  messaging: z.array(MetaMessagingEventSchema).optional(),
  changes:   z.array(MetaChangeEventSchema).optional(),
}).passthrough();

export type MetaWebhookEntry = z.infer<typeof MetaWebhookEntrySchema>;

export const MetaWebhookPayloadSchema = z.object({
  object: z.string(),
  entry:  z.array(MetaWebhookEntrySchema),
}).passthrough();

export type MetaWebhookPayload = z.infer<typeof MetaWebhookPayloadSchema>;
