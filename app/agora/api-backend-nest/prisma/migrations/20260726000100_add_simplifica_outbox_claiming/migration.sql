-- SIMPLIFICA: el worker Go consume la outbox durable del backend.
-- `sequence` preserva el orden declarado por el motor dentro de una decisión.
ALTER TABLE simplifica_outbox
  ADD COLUMN IF NOT EXISTS sequence integer NOT NULL DEFAULT 0;

-- Las decisiones creadas antes de esta migración no tienen orden persistido.
-- Se reconstruye usando el orden estable que ya tenían al ser insertadas.
WITH numbered AS (
  SELECT action_id,
         row_number() OVER (
           PARTITION BY decision_id
           ORDER BY created_at, action_id
         ) - 1 AS sequence
  FROM simplifica_outbox
)
UPDATE simplifica_outbox outbox
SET sequence = numbered.sequence
FROM numbered
WHERE outbox.action_id = numbered.action_id;

CREATE UNIQUE INDEX IF NOT EXISTS simplifica_outbox_decision_sequence_uq
  ON simplifica_outbox (decision_id, sequence);

CREATE INDEX IF NOT EXISTS simplifica_outbox_claim_order_idx
  ON simplifica_outbox (status, next_attempt_at, created_at, sequence);
