-- CreateTable: employee_previsiones_history (provider fields separated from salary history)
CREATE TABLE "employee_previsiones_history" (
    "id" SERIAL NOT NULL,
    "employee_profile_id" INTEGER NOT NULL,
    "effective_from" DATE NOT NULL,
    "health_provider" VARCHAR(100),
    "pension_provider" VARCHAR(100),
    "compensation_fund" VARCHAR(100),
    "unemployment_insurance" VARCHAR(100),
    "mutual_provider" VARCHAR(100),
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "employee_previsiones_history_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "idx_previsiones_history_profile_date" ON "employee_previsiones_history"("employee_profile_id", "effective_from" DESC);

-- AddForeignKey
ALTER TABLE "employee_previsiones_history" ADD CONSTRAINT "fk_previsiones_history_employee_profile"
    FOREIGN KEY ("employee_profile_id") REFERENCES "employee_profile"("id")
    ON DELETE CASCADE ON UPDATE NO ACTION;

-- Backfill: migrate existing provider data from salary history to previsiones history
-- One previsiones entry per employee from their earliest salary history entry
INSERT INTO "employee_previsiones_history" (
    "employee_profile_id", "effective_from",
    "health_provider", "pension_provider", "compensation_fund",
    "unemployment_insurance", "mutual_provider", "notes", "created_at"
)
SELECT DISTINCT ON (sh.employee_profile_id)
    sh.employee_profile_id,
    sh.effective_from,
    sh.health_provider,
    sh.pension_provider,
    sh.compensation_fund,
    sh.unemployment_insurance,
    sh.mutual_provider,
    'Migrado desde historial salarial',
    sh.created_at
FROM "employee_salary_history" sh
WHERE sh.health_provider IS NOT NULL
   OR sh.pension_provider IS NOT NULL
   OR sh.compensation_fund IS NOT NULL
   OR sh.unemployment_insurance IS NOT NULL
   OR sh.mutual_provider IS NOT NULL
ORDER BY sh.employee_profile_id, sh.effective_from ASC;

-- Also backfill from employee_profile for those with no salary history entries with providers
INSERT INTO "employee_previsiones_history" (
    "employee_profile_id", "effective_from",
    "health_provider", "pension_provider", "compensation_fund",
    "unemployment_insurance", "mutual_provider", "notes"
)
SELECT
    ep.id,
    COALESCE(ep.hire_date::DATE, ep.created_at::DATE),
    ep.health_provider,
    ep.pension_provider,
    ep.compensation_fund,
    ep.unemployment_insurance,
    ep.mutual_provider,
    'Migrado desde perfil laboral'
FROM "employee_profile" ep
WHERE (ep.health_provider IS NOT NULL OR ep.pension_provider IS NOT NULL
    OR ep.compensation_fund IS NOT NULL OR ep.unemployment_insurance IS NOT NULL
    OR ep.mutual_provider IS NOT NULL)
  AND ep.id NOT IN (
    SELECT DISTINCT employee_profile_id FROM "employee_previsiones_history"
  );

-- Drop provider columns from employee_salary_history
ALTER TABLE "employee_salary_history" DROP COLUMN IF EXISTS "health_provider";
ALTER TABLE "employee_salary_history" DROP COLUMN IF EXISTS "pension_provider";
ALTER TABLE "employee_salary_history" DROP COLUMN IF EXISTS "compensation_fund";
ALTER TABLE "employee_salary_history" DROP COLUMN IF EXISTS "unemployment_insurance";
ALTER TABLE "employee_salary_history" DROP COLUMN IF EXISTS "mutual_provider";
