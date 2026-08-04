-- DataMigration (idempotente, backfill historico)
-- Reemplaza la logica que corria en runtime en MetaInboxSchemaService.ensureSchema()
-- y SettingsRepository.ensureThreadAssignmentSettingsRow(). El schema (CREATE TABLE /
-- ALTER TABLE) de esas tablas ya vive en migraciones anteriores
-- (0_init, 20260709211856_baseline_meta_inbox_schema, 20260710020819_threads_domain_refactor);
-- esta migracion solo porta el backfill/seed de datos, para que un ambiente nuevo
-- (restore, dev clone) quede en el mismo estado sin depender de codigo en runtime.

-- Seed: fila default de thread_assignment_settings (id=1)
INSERT INTO thread_assignment_settings (
  id,
  mode,
  assignment_scope,
  allow_reassignment,
  auto_assign_on_human,
  sticky_assignment,
  timezone,
  max_open_threads_per_user,
  updated_at
)
VALUES (
  1,
  'round_robin',
  'by_phone_access',
  true,
  true,
  false,
  'America/Santiago',
  NULL,
  now()
)
ON CONFLICT (id) DO NOTHING;

-- Backfill: thread_events (THREAD_CREATED) desde threads existentes
INSERT INTO thread_events (
  session_id, thread_id, actor_external_id, object_type, event_type,
  event_source, to_value, provider, source_channel, metadata, occurred_at, dedupe_key
)
SELECT
  t.session_id, t.id, t.actor_external_id, t.object_type, 'THREAD_CREATED', 'SYSTEM',
  t.thread_status,
  CASE WHEN t.object_type = 'WHATSAPP' THEN 'BAILEYS' ELSE 'META' END,
  t.source_channel,
  jsonb_build_object('backfilledFrom', 'threads', 'attentionMode', t.attention_mode, 'threadStage', t.thread_stage),
  COALESCE(t.opened_at, t.created_at, now()),
  'THREAD_CREATED:' || t.session_id
FROM threads t
ON CONFLICT (dedupe_key) DO NOTHING;

-- Backfill: thread_events (MESSAGE_INCOMING/OUTGOING) desde thread_messages existentes
INSERT INTO thread_events (
  session_id, thread_id, actor_external_id, object_type, event_type, event_source,
  external_event_id, message_external_id, direction, provider, source_channel, metadata, occurred_at, dedupe_key
)
SELECT
  m.session_id, t.id, m.actor_external_id, m.object_type,
  CASE WHEN m.direction = 'OUTGOING' THEN 'MESSAGE_OUTGOING' ELSE 'MESSAGE_INCOMING' END,
  CASE
    WHEN m.direction = 'OUTGOING' THEN COALESCE(NULLIF(m.content_json->>'senderType', ''), 'SYSTEM')
    ELSE COALESCE(m.provider, 'META')
  END,
  m.external_event_id, m.message_external_id, m.direction, m.provider, m.source_channel,
  jsonb_build_object('backfilledFrom', 'thread_messages', 'eventKind', m.event_kind, 'status', m.status, 'messageType', COALESCE(m.content_json->>'messageType', NULL)),
  m.occurred_at,
  (CASE WHEN m.direction = 'OUTGOING' THEN 'MESSAGE_OUTGOING:' ELSE 'MESSAGE_INCOMING:' END) || m.external_event_id
FROM thread_messages m
LEFT JOIN threads t ON t.session_id = m.session_id
ON CONFLICT (dedupe_key) DO NOTHING;

-- Backfill: thread_messages desde n8n_message_sessions (tabla legacy, ya no recibe escrituras)
INSERT INTO thread_messages (
  session_id, external_event_id, message_external_id, actor_external_id,
  provider, object_type, source_channel, event_kind, direction,
  content_text, content_json, in_reply_to_external_event_id,
  status, occurred_at, received_at, created_at, updated_at
)
SELECT
  session_id, external_event_id, message_external_id, actor_external_id,
  provider, object_type, source_channel, event_kind, direction,
  content_text, content_json, in_reply_to_external_event_id,
  status, occurred_at, received_at, created_at, updated_at
FROM n8n_message_sessions
ON CONFLICT (external_event_id) DO NOTHING;

-- Backfill: threads faltantes derivados de thread_messages
INSERT INTO threads (
  session_id, actor_external_id, object_type, source_channel,
  last_message_text, last_direction, last_message_at, last_incoming_at, last_outgoing_at, metadata
)
SELECT DISTINCT ON (s.session_id)
  s.session_id, s.actor_external_id, s.object_type, s.source_channel,
  s.content_text, s.direction, s.occurred_at,
  (SELECT s2.occurred_at FROM thread_messages s2 WHERE s2.session_id = s.session_id AND s2.direction = 'INCOMING' ORDER BY s2.occurred_at DESC LIMIT 1),
  (SELECT s3.occurred_at FROM thread_messages s3 WHERE s3.session_id = s.session_id AND s3.direction = 'OUTGOING' ORDER BY s3.occurred_at DESC LIMIT 1),
  jsonb_build_object('backfilledFrom', 'thread_messages')
FROM thread_messages s
WHERE s.direction IN ('INCOMING', 'OUTGOING')
ORDER BY s.session_id, s.occurred_at DESC
ON CONFLICT (session_id) DO NOTHING;

-- Recompute: last_message_* en threads a partir del ultimo mensaje visible en thread_messages
-- (correccion puntual asociada al backfill de arriba; el mantenimiento en caliente ya
-- lo hace IncomingMessagePersistenceRepository en cada mensaje entrante)
WITH visible_last AS (
  SELECT DISTINCT ON (s.session_id) s.session_id, s.content_text, s.direction, s.occurred_at
  FROM thread_messages s WHERE s.direction IN ('INCOMING', 'OUTGOING')
  ORDER BY s.session_id, s.occurred_at DESC
),
visible_incoming AS (SELECT s.session_id, MAX(s.occurred_at) AS last_incoming_at FROM thread_messages s WHERE s.direction = 'INCOMING' GROUP BY s.session_id),
visible_outgoing AS (SELECT s.session_id, MAX(s.occurred_at) AS last_outgoing_at FROM thread_messages s WHERE s.direction = 'OUTGOING' GROUP BY s.session_id)
UPDATE threads t
SET last_message_text = vl.content_text, last_direction = vl.direction, last_message_at = vl.occurred_at,
    last_incoming_at = vi.last_incoming_at, last_outgoing_at = vo.last_outgoing_at, updated_at = now()
FROM visible_last vl
LEFT JOIN visible_incoming vi ON vi.session_id = vl.session_id
LEFT JOIN visible_outgoing vo ON vo.session_id = vl.session_id
WHERE t.session_id = vl.session_id;
