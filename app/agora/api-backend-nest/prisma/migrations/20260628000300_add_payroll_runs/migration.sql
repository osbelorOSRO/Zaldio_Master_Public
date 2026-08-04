CREATE TYPE "payroll_run_status" AS ENUM (
  'DRAFT',
  'CALCULATED',
  'APPROVED',
  'PAID',
  'ANNULLED'
);

CREATE TYPE "payroll_component_type" AS ENUM (
  'BASE_SALARY',
  'FIXED_GRATIFICATION',
  'POINT_BONUS',
  'SALES_COMMISSION',
  'WEEKLY_REST',
  'QUALITY_BONUS',
  'VACATION_BONUS',
  'LEGAL_DISCOUNT',
  'MANUAL_ADJUSTMENT'
);

CREATE TABLE "payroll_run" (
  "id" SERIAL NOT NULL,
  "year" SMALLINT NOT NULL,
  "month" SMALLINT NOT NULL,
  "status" "payroll_run_status" NOT NULL DEFAULT 'DRAFT',
  "employee_count" INTEGER NOT NULL DEFAULT 0,
  "package_count" INTEGER NOT NULL DEFAULT 0,
  "labor_days_count" INTEGER NOT NULL DEFAULT 0,
  "payable_non_working_days_count" INTEGER NOT NULL DEFAULT 0,
  "base_salary_total" INTEGER NOT NULL DEFAULT 0,
  "fixed_gratification_total" INTEGER NOT NULL DEFAULT 0,
  "point_bonus_total" INTEGER NOT NULL DEFAULT 0,
  "sales_commission_total" INTEGER NOT NULL DEFAULT 0,
  "weekly_rest_total" INTEGER NOT NULL DEFAULT 0,
  "quality_bonus_total" INTEGER NOT NULL DEFAULT 0,
  "vacation_bonus_total" INTEGER NOT NULL DEFAULT 0,
  "taxable_gross_total" INTEGER NOT NULL DEFAULT 0,
  "legal_discounts_total" INTEGER NOT NULL DEFAULT 0,
  "net_payable_total" INTEGER NOT NULL DEFAULT 0,
  "package_ids" INTEGER[] NOT NULL DEFAULT ARRAY[]::INTEGER[],
  "snapshot" JSONB NOT NULL,
  "calculated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "approved_at" TIMESTAMPTZ(6),
  "paid_at" TIMESTAMPTZ(6),
  "annulled_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "payroll_run_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "chk_payroll_run_month" CHECK ("month" BETWEEN 1 AND 12),
  CONSTRAINT "chk_payroll_run_year" CHECK ("year" BETWEEN 2020 AND 2100)
);

CREATE TABLE "payroll_employee_result" (
  "id" SERIAL NOT NULL,
  "payroll_run_id" INTEGER NOT NULL,
  "employee_profile_id" INTEGER NOT NULL,
  "user_id" INTEGER NOT NULL,
  "username" VARCHAR(100) NOT NULL,
  "full_name" VARCHAR(200) NOT NULL,
  "run" VARCHAR(20),
  "base_salary" INTEGER NOT NULL DEFAULT 0,
  "fixed_gratification" INTEGER NOT NULL DEFAULT 0,
  "point_bonus" INTEGER NOT NULL DEFAULT 0,
  "sales_commission" INTEGER NOT NULL DEFAULT 0,
  "weekly_rest" INTEGER NOT NULL DEFAULT 0,
  "quality_bonus" INTEGER NOT NULL DEFAULT 0,
  "vacation_bonus" INTEGER NOT NULL DEFAULT 0,
  "taxable_gross" INTEGER NOT NULL DEFAULT 0,
  "legal_discounts" INTEGER NOT NULL DEFAULT 0,
  "net_payable_estimate" INTEGER NOT NULL DEFAULT 0,
  "package_ids" INTEGER[] NOT NULL DEFAULT ARRAY[]::INTEGER[],
  "warnings" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "snapshot" JSONB NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "payroll_employee_result_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "fk_payroll_employee_result_run"
    FOREIGN KEY ("payroll_run_id") REFERENCES "payroll_run"("id")
    ON DELETE CASCADE ON UPDATE NO ACTION,
  CONSTRAINT "fk_payroll_employee_result_employee_profile"
    FOREIGN KEY ("employee_profile_id") REFERENCES "employee_profile"("id")
    ON DELETE RESTRICT ON UPDATE NO ACTION,
  CONSTRAINT "fk_payroll_employee_result_user"
    FOREIGN KEY ("user_id") REFERENCES "usuarios"("id")
    ON DELETE RESTRICT ON UPDATE NO ACTION
);

CREATE TABLE "payroll_component" (
  "id" SERIAL NOT NULL,
  "payroll_employee_result_id" INTEGER NOT NULL,
  "type" "payroll_component_type" NOT NULL,
  "label" VARCHAR(120) NOT NULL,
  "amount" INTEGER NOT NULL DEFAULT 0,
  "taxable" BOOLEAN NOT NULL DEFAULT true,
  "editable" BOOLEAN NOT NULL DEFAULT false,
  "source" VARCHAR(80) NOT NULL,
  "metadata" JSONB NOT NULL DEFAULT '{}',
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "payroll_component_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "fk_payroll_component_employee_result"
    FOREIGN KEY ("payroll_employee_result_id") REFERENCES "payroll_employee_result"("id")
    ON DELETE CASCADE ON UPDATE NO ACTION
);

CREATE UNIQUE INDEX "uq_payroll_run_period"
  ON "payroll_run"("year", "month");

CREATE INDEX "idx_payroll_run_status"
  ON "payroll_run"("status");

CREATE UNIQUE INDEX "uq_payroll_employee_result_run_employee"
  ON "payroll_employee_result"("payroll_run_id", "employee_profile_id");

CREATE INDEX "idx_payroll_employee_result_user"
  ON "payroll_employee_result"("user_id");

CREATE UNIQUE INDEX "uq_payroll_component_employee_type"
  ON "payroll_component"("payroll_employee_result_id", "type");

CREATE INDEX "idx_payroll_component_type"
  ON "payroll_component"("type");
