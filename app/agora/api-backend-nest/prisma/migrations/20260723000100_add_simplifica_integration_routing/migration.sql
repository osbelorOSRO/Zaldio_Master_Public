ALTER TABLE "integration_config"
  ADD COLUMN IF NOT EXISTS "simplifica_enabled" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "enabled_tramites" JSONB;
