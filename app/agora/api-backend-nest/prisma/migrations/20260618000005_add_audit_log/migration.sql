CREATE TABLE "audit_log" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "occurred_at" TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  "actor_user_id" INTEGER,
  "action" VARCHAR(120) NOT NULL,
  "entity_type" VARCHAR(60) NOT NULL,
  "entity_id" VARCHAR(120),
  "metadata" JSONB NOT NULL DEFAULT '{}'::jsonb,
  CONSTRAINT "audit_log_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "audit_log_occurred_at_idx"
ON "audit_log"("occurred_at" DESC);

CREATE INDEX "audit_log_entity_idx"
ON "audit_log"("entity_type", "entity_id");

CREATE INDEX "audit_log_actor_idx"
ON "audit_log"("actor_user_id", "occurred_at" DESC);
