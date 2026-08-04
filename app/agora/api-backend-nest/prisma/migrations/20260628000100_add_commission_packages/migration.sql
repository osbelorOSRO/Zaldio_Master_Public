CREATE TYPE "commission_package_status" AS ENUM (
  'CALCULATED',
  'APPROVED',
  'PACKAGED',
  'LIQUIDATED',
  'ANNULLED'
);

CREATE TABLE "commission_package" (
  "id" SERIAL NOT NULL,
  "origin_year" SMALLINT NOT NULL,
  "origin_month" SMALLINT NOT NULL,
  "payment_year" SMALLINT NOT NULL,
  "payment_month" SMALLINT NOT NULL,
  "status" "commission_package_status" NOT NULL DEFAULT 'CALCULATED',
  "employee_count" INTEGER NOT NULL DEFAULT 0,
  "sales_count" INTEGER NOT NULL DEFAULT 0,
  "total_points" DECIMAL(10,2) NOT NULL DEFAULT 0,
  "commissionable_points" DECIMAL(10,2) NOT NULL DEFAULT 0,
  "point_bonus_total" INTEGER NOT NULL DEFAULT 0,
  "sales_commission_total" INTEGER NOT NULL DEFAULT 0,
  "commercial_variable_total" INTEGER NOT NULL DEFAULT 0,
  "snapshot" JSONB NOT NULL,
  "calculated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "approved_at" TIMESTAMPTZ(6),
  "annulled_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "commission_package_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "chk_commission_package_origin_month" CHECK ("origin_month" BETWEEN 1 AND 12),
  CONSTRAINT "chk_commission_package_payment_month" CHECK ("payment_month" BETWEEN 1 AND 12),
  CONSTRAINT "chk_commission_package_non_negative_totals" CHECK (
    "employee_count" >= 0
    AND "sales_count" >= 0
    AND "total_points" >= 0
    AND "commissionable_points" >= 0
    AND "point_bonus_total" >= 0
    AND "sales_commission_total" >= 0
    AND "commercial_variable_total" >= 0
  )
);

CREATE UNIQUE INDEX "uq_commission_package_origin_period"
  ON "commission_package"("origin_year", "origin_month");

CREATE INDEX "idx_commission_package_payment_period"
  ON "commission_package"("payment_year", "payment_month");

CREATE INDEX "idx_commission_package_status"
  ON "commission_package"("status");
