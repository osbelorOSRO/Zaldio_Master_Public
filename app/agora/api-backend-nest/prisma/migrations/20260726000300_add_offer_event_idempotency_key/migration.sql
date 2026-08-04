ALTER TABLE "thread_offer_events"
  ADD COLUMN IF NOT EXISTS "idempotency_key" VARCHAR(180);

CREATE UNIQUE INDEX IF NOT EXISTS "thread_offer_events_idempotency_key_uq"
  ON "thread_offer_events"("idempotency_key");
