CREATE TYPE "legal_deduction_type" AS ENUM (
  'AFP',
  'HEALTH',
  'UNEMPLOYMENT',
  'OTHER'
);

CREATE TYPE "employment_contract_type" AS ENUM (
  'INDEFINITE',
  'FIXED_TERM',
  'WORK_OR_SERVICE'
);

ALTER TABLE "employee_profile"
  ADD COLUMN "contract_type" "employment_contract_type" NOT NULL DEFAULT 'INDEFINITE';

CREATE TABLE "legal_deduction_rule" (
  "id" SERIAL NOT NULL,
  "type" "legal_deduction_type" NOT NULL,
  "provider_name" VARCHAR(120) NOT NULL,
  "label" VARCHAR(160) NOT NULL,
  "percentage" DECIMAL(7,4) NOT NULL,
  "fixed_amount" INTEGER NOT NULL DEFAULT 0,
  "taxable_base" VARCHAR(80) NOT NULL DEFAULT 'TAXABLE_GROSS',
  "effective_from" DATE NOT NULL,
  "effective_to" DATE,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "legal_deduction_rule_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "chk_legal_deduction_rule_percentage" CHECK ("percentage" >= 0),
  CONSTRAINT "chk_legal_deduction_rule_fixed_amount" CHECK ("fixed_amount" >= 0),
  CONSTRAINT "chk_legal_deduction_rule_dates" CHECK ("effective_to" IS NULL OR "effective_to" >= "effective_from")
);

CREATE INDEX "idx_legal_deduction_rule_lookup"
  ON "legal_deduction_rule"("type", "provider_name", "active", "effective_from");

CREATE INDEX "idx_legal_deduction_rule_active"
  ON "legal_deduction_rule"("active");
