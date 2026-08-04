-- SIMPLIFICA — checkpoint durable, decision records y outbox propio.
-- Mismo patrón que commercial_checks / automation_outbox: DDL crudo, sin
-- `model` en prisma/schema.prisma, acceso vía $queryRawUnsafe/$executeRawUnsafe.
-- Ver simplifica/diseno_tecnico_simplifica_v3.md secciones 5.1.1, 8, 8.1.

-- ─── simplifica_checkpoints (A-P04, sección 5.1.1) ─────────────────────────
-- Una fila por session_id: foto del estado actual del hilo, no historial.
-- El historial de decisiones vive en simplifica_decisions (abajo).

CREATE TABLE IF NOT EXISTS simplifica_checkpoints (
  checkpoint_id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id            varchar(255) NOT NULL,
  actor_id              varchar(255) NOT NULL,
  flow_id               varchar(120) NOT NULL,
  flow_version          int NOT NULL,
  node_id               varchar(120) NOT NULL,
  revision              bigint NOT NULL DEFAULT 0,
  pending_focus_id      varchar(120),
  active_evaluation_id  uuid,
  status                varchar(32) NOT NULL DEFAULT 'active'
    CHECK (status IN (
      'active', 'completed', 'not_eligible', 'handed_off',
      'abandoned', 'cancelled', 'out_of_scope',
      'technical_failure'
    )),
  text_catalog_version   int NOT NULL,
  offer_catalog_snapshot varchar(80) NOT NULL,
  prompt_version         int NOT NULL,
  schema_version         int NOT NULL,
  created_at             timestamptz NOT NULL DEFAULT now(),
  updated_at             timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS simplifica_checkpoints_session_uq
  ON simplifica_checkpoints (session_id);

-- Barrido de reconciliación de evaluaciones (sección 5.2.1): evaluaciones
-- activas sin resultado hace rato.
CREATE INDEX IF NOT EXISTS simplifica_checkpoints_status_idx
  ON simplifica_checkpoints (status);

CREATE INDEX IF NOT EXISTS simplifica_checkpoints_active_evaluation_idx
  ON simplifica_checkpoints (active_evaluation_id)
  WHERE active_evaluation_id IS NOT NULL;

-- Consulta de checkpoints activos que referencian una versión de flujo dada
-- (sección 11.3: retención de una versión mientras existan hilos activos).
CREATE INDEX IF NOT EXISTS simplifica_checkpoints_flow_version_idx
  ON simplifica_checkpoints (flow_id, flow_version);

-- ─── simplifica_decisions — decision record (sección 8.2) ─────────────────
-- decision_id es provisto por el llamador (SIMPLIFICA) y es la clave de
-- idempotencia del commit: reintentar el mismo decisionId nunca duplica.

CREATE TABLE IF NOT EXISTS simplifica_decisions (
  decision_id      uuid PRIMARY KEY,
  session_id       varchar(255) NOT NULL,
  previous_node    varchar(120) NOT NULL,
  next_node        varchar(120) NOT NULL,
  revision         bigint NOT NULL,
  events           jsonb NOT NULL DEFAULT '[]'::jsonb,
  state_patch      jsonb NOT NULL DEFAULT '{}'::jsonb,
  checkpoint_patch  jsonb NOT NULL DEFAULT '{}'::jsonb,
  thread_projection jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at       timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS simplifica_decisions_session_idx
  ON simplifica_decisions (session_id, created_at DESC);

-- ─── simplifica_outbox — outbox propio (A-P07, sección 8.1) ───────────────
-- No reutiliza automation_outbox: ese outbox solo tiene 3 estados
-- (pending/published/failed) y lo consume exclusivamente
-- conversational-turn.repository.ts (flujo distinto). SIMPLIFICA necesita
-- los 5 estados de la sección 8.1.

CREATE TABLE IF NOT EXISTS simplifica_outbox (
  action_id        uuid PRIMARY KEY,
  decision_id      uuid NOT NULL,
  session_id       varchar(255) NOT NULL,
  action_type      varchar(60) NOT NULL,
  payload          jsonb NOT NULL DEFAULT '{}'::jsonb,
  idempotency_key  varchar(180),
  status           varchar(20) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'in_flight', 'delivered', 'failed', 'dead_letter')),
  attempts         int NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  next_attempt_at  timestamptz NOT NULL DEFAULT now(),
  delivered_at     timestamptz,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS simplifica_outbox_session_idx
  ON simplifica_outbox (session_id, created_at DESC);

CREATE INDEX IF NOT EXISTS simplifica_outbox_status_idx
  ON simplifica_outbox (status);

-- Cola de reintento de workers: solo filas todavía accionables.
CREATE INDEX IF NOT EXISTS simplifica_outbox_next_attempt_idx
  ON simplifica_outbox (next_attempt_at)
  WHERE status IN ('pending', 'failed');

CREATE INDEX IF NOT EXISTS simplifica_outbox_decision_idx
  ON simplifica_outbox (decision_id);
