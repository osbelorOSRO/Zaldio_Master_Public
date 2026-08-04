-- CreateEnum
CREATE TYPE "integration_type" AS ENUM ('WHATSAPP', 'META_PAGE', 'META_INSTAGRAM', 'FCA');

-- CreateTable: configuración de comportamiento por canal
CREATE TABLE "integration_config" (
    "id"                          SERIAL NOT NULL,
    "integration_type"            "integration_type" NOT NULL,
    "welcome_enabled"             BOOLEAN NOT NULL DEFAULT true,
    "welcome_text"                TEXT,
    "classification_webhook_url"  VARCHAR(500),
    "automation_enabled"          BOOLEAN NOT NULL DEFAULT false,
    "automation_webhook_url"      VARCHAR(500),
    "updated_at"                  TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "integration_config_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "integration_config_integration_type_key" ON "integration_config"("integration_type");

-- Seed: una fila por canal con defaults
INSERT INTO "integration_config" ("integration_type") VALUES
    ('WHATSAPP'),
    ('META_PAGE'),
    ('META_INSTAGRAM'),
    ('FCA');
