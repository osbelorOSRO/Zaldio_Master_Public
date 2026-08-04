CREATE TABLE "employee_salary_history" (
    "id" SERIAL NOT NULL,
    "employee_profile_id" INTEGER NOT NULL,
    "effective_from" DATE NOT NULL,
    "base_salary" INTEGER NOT NULL,
    "fixed_gratification" INTEGER NOT NULL,
    "health_provider" VARCHAR(100),
    "pension_provider" VARCHAR(100),
    "compensation_fund" VARCHAR(100),
    "unemployment_insurance" VARCHAR(100),
    "mutual_provider" VARCHAR(100),
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "employee_salary_history_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "employee_salary_history" ADD CONSTRAINT "fk_salary_history_employee_profile"
    FOREIGN KEY ("employee_profile_id") REFERENCES "employee_profile"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

CREATE INDEX "idx_salary_history_profile_date" ON "employee_salary_history"("employee_profile_id", "effective_from" DESC);

-- Backfill: un registro inicial por colaborador existente usando hire_date o created_at como fecha de vigencia
INSERT INTO "employee_salary_history" (
    "employee_profile_id", "effective_from", "base_salary", "fixed_gratification",
    "health_provider", "pension_provider", "compensation_fund", "unemployment_insurance", "mutual_provider",
    "notes"
)
SELECT
    "id",
    COALESCE("hire_date"::DATE, "created_at"::DATE),
    "base_salary",
    "fixed_gratification",
    "health_provider",
    "pension_provider",
    "compensation_fund",
    "unemployment_insurance",
    "mutual_provider",
    'Registro inicial migrado automáticamente'
FROM "employee_profile";
