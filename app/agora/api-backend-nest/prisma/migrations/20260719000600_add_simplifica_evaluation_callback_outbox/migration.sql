-- SIMPLIFICA — outbox durable para el callback de resultado de evaluación
-- hacia SIMPLIFICA (TASK-022, worker de polling). Mismo patrón DDL crudo
-- que el resto de migraciones SIMPLIFICA: sin `model` en
-- prisma/schema.prisma, acceso vía $queryRawUnsafe/$executeRawUnsafe.
--
-- NO reutiliza `simplifica_outbox` (migración 20260719000100): esa tabla es
-- el outbox de acciones declarativas del motor (`decision_id` NOT NULL,
-- escrita por decision-commit.repository.ts dentro del commit de una
-- decisión) — dirección/forma equivocada para un resultado generado por
-- este worker de polling, que corre fuera de cualquier commit de decisión y
-- no tiene un `decision_id` que referenciar.
--
-- Este migration SOLO crea el registro durable (INSERT idempotente vía
-- `idempotency_key`). La entrega HTTP a SIMPLIFICA, la validación de
-- resultado tardío y el reintento/dead-letter los implementa TASK-023.

CREATE TABLE IF NOT EXISTS simplifica_evaluation_callbacks (
  callback_id        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  commercial_check_id uuid NOT NULL,
  session_id         varchar(255) NOT NULL,
  mode               varchar(40) NOT NULL,
  input_fingerprint  varchar(64),
  payload            jsonb NOT NULL DEFAULT '{}'::jsonb,
  idempotency_key    varchar(180) UNIQUE,
  status             varchar(20) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'in_flight', 'delivered', 'failed', 'dead_letter')),
  attempts           int NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  next_attempt_at    timestamptz NOT NULL DEFAULT now(),
  delivered_at       timestamptz,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now()
);

-- Cola de entrega de TASK-023: solo filas todavía accionables.
CREATE INDEX IF NOT EXISTS simplifica_evaluation_callbacks_status_idx
  ON simplifica_evaluation_callbacks (status);

CREATE INDEX IF NOT EXISTS simplifica_evaluation_callbacks_next_attempt_idx
  ON simplifica_evaluation_callbacks (next_attempt_at)
  WHERE status IN ('pending', 'failed');

-- Correlación 1:N esperada 1:1 en la práctica (AC3: a lo sumo un callback
-- vigente por evaluación, enforced por `idempotency_key` UNIQUE).
CREATE INDEX IF NOT EXISTS simplifica_evaluation_callbacks_commercial_check_idx
  ON simplifica_evaluation_callbacks (commercial_check_id);
