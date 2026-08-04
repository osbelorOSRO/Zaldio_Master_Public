-- SIMPLIFICA — correlación de evaluaciones sobre `commercial_checks`
-- (TASK-021, diseño técnico v3 secciones 9.1/9.2/9.3.1). Mismo patrón que el
-- resto de migraciones SIMPLIFICA: DDL crudo, sin `model` en
-- prisma/schema.prisma.
--
-- CRÍTICO: `commercial_checks` es una tabla PREEXISTENTE consumida por
-- src/meta-inbox/repositories/conversational-turn.repository.ts (flujo N8N
-- legacy). Este migration solo AGREGA columnas nullable — no toca
-- `check_type`, `stage_actual` ni ningún constraint/índice legacy. Las filas
-- legacy siguen insertándose exactamente igual (las columnas nuevas quedan
-- NULL para ellas).

ALTER TABLE commercial_checks
  ADD COLUMN IF NOT EXISTS flow_id varchar(120),
  ADD COLUMN IF NOT EXISTS mode varchar(40),
  ADD COLUMN IF NOT EXISTS input_fingerprint varchar(64),
  ADD COLUMN IF NOT EXISTS attempt int NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS created_revision bigint,
  ADD COLUMN IF NOT EXISTS replaced_by uuid,
  ADD COLUMN IF NOT EXISTS evaluation_status varchar(24),
  ADD COLUMN IF NOT EXISTS business_outcome varchar(16);

-- `mode` (sección 10.1): los 4 checkTypes independientes de precheck-service.
-- NULL permitido para filas legacy (N8N) que nunca fijan este campo.
ALTER TABLE commercial_checks
  DROP CONSTRAINT IF EXISTS commercial_checks_mode_check;
ALTER TABLE commercial_checks
  ADD CONSTRAINT commercial_checks_mode_check
  CHECK (mode IS NULL OR mode IN (
    'habilitacion', 'portabilidad', 'salto_rut', 'salto_rut_linea'
  ));

-- `evaluation_status` (sección 9.1) — ciclo de vida SIMPLIFICA, distinto del
-- `status` legacy (queued/processing/completed/error/timeout, sección de
-- conversational-turn). NULL para filas legacy.
ALTER TABLE commercial_checks
  DROP CONSTRAINT IF EXISTS commercial_checks_evaluation_status_check;
ALTER TABLE commercial_checks
  ADD CONSTRAINT commercial_checks_evaluation_status_check
  CHECK (evaluation_status IS NULL OR evaluation_status IN (
    'requested', 'queued', 'processing', 'completed',
    'failed', 'timed_out', 'cancelled', 'superseded'
  ));

-- `business_outcome` (sección 9.1) — resultado COMERCIAL, deliberadamente
-- separado de `evaluation_status`: una falla técnica es
-- evaluation_status=failed/timed_out con business_outcome NULL, nunca
-- not_eligible.
ALTER TABLE commercial_checks
  DROP CONSTRAINT IF EXISTS commercial_checks_business_outcome_check;
ALTER TABLE commercial_checks
  ADD CONSTRAINT commercial_checks_business_outcome_check
  CHECK (business_outcome IS NULL OR business_outcome IN (
    'eligible', 'not_eligible', 'partial'
  ));

-- AC1 (TASK-021): a lo sumo una evaluación vigente (no superseded, no
-- terminal-fallida) por fingerprint — enforcement a nivel de BD, no solo en
-- código. `completed` cuenta como vigente porque section 9.3.1 solo
-- reemplaza una evaluación al detectar un fingerprint distinto (corrección),
-- nunca por terminar.
CREATE UNIQUE INDEX IF NOT EXISTS commercial_checks_live_fingerprint_uq
  ON commercial_checks (input_fingerprint)
  WHERE input_fingerprint IS NOT NULL
    AND evaluation_status IN ('requested', 'queued', 'processing', 'completed')
    AND replaced_by IS NULL;

-- Reconciliador (TASK-024): evaluaciones activas/estancadas por antigüedad.
CREATE INDEX IF NOT EXISTS commercial_checks_evaluation_status_updated_idx
  ON commercial_checks (evaluation_status, updated_at)
  WHERE evaluation_status IS NOT NULL;

-- Chequeo de "vigente compatible" por subject (sección 9.3.1): una
-- evaluación vigente por (session_id, mode) a la vez.
CREATE INDEX IF NOT EXISTS commercial_checks_session_mode_live_idx
  ON commercial_checks (session_id, mode, evaluation_status)
  WHERE mode IS NOT NULL;

-- Correlación superseded → nueva (sección 9.2).
CREATE INDEX IF NOT EXISTS commercial_checks_replaced_by_idx
  ON commercial_checks (replaced_by)
  WHERE replaced_by IS NOT NULL;
