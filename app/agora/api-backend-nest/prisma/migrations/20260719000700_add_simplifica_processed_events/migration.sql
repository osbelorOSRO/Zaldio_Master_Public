-- SIMPLIFICA — ledger de idempotencia de resultados de evaluación
-- (TASK-023, diseño técnico v3 sección 9.4: "El eventId no fue procesado").
-- Mismo patrón DDL crudo que el resto de migraciones SIMPLIFICA: sin
-- `model` en prisma/schema.prisma, acceso vía $queryRawUnsafe/$executeRawUnsafe.
--
-- Un `eventId` se deriva de forma determinística a partir del
-- `commercialCheckId` (p.ej. 'eval_result:<commercialCheckId>') porque el
-- callback de precheck-service no trae un eventId propio. La clave primaria
-- es la guarda de idempotencia: `INSERT ... ON CONFLICT (event_id) DO
-- NOTHING` — un conflicto significa "ya procesado", se salta sin reaplicar
-- ningún efecto (AC "callback duplicado no repite efectos").
--
-- También sirve de auditoría (`outcome` + `reason`) para resultados
-- tardíos/descartados (sección 9.4: "un resultado viejo se ignora y
-- audita") — no se sobreescribe nunca una fila ya insertada.

CREATE TABLE IF NOT EXISTS simplifica_processed_events (
  event_id           varchar(180) PRIMARY KEY,
  session_id         varchar(255) NOT NULL,
  commercial_check_id uuid,
  processed_at       timestamptz NOT NULL DEFAULT now(),
  outcome            varchar(24) NOT NULL
    CHECK (outcome IN ('applied', 'discarded')),
  reason             varchar(64)
    CHECK (reason IN (
      'SESSION_MISMATCH', 'NOT_ACTIVE_EVALUATION', 'FINGERPRINT_MISMATCH',
      'SUPERSEDED', 'INCOMPATIBLE_NODE', 'ALREADY_PROCESSED'
    ))
);

-- Reconstrucción/auditoría por hilo (sección 9.5: consulta de respaldo).
CREATE INDEX IF NOT EXISTS simplifica_processed_events_session_idx
  ON simplifica_processed_events (session_id, processed_at DESC);

-- Correlación con la evaluación de origen — útil para TASK-024
-- (reconciliador) al cruzar contra `commercial_checks`/callbacks pendientes.
CREATE INDEX IF NOT EXISTS simplifica_processed_events_commercial_check_idx
  ON simplifica_processed_events (commercial_check_id)
  WHERE commercial_check_id IS NOT NULL;
