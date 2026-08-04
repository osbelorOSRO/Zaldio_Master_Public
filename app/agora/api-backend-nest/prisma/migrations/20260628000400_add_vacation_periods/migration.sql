CREATE TYPE "vacation_period_status" AS ENUM (
  'ACTIVE',
  'ANNULLED'
);

CREATE TABLE "vacation_period" (
  "id" SERIAL NOT NULL,
  "employee_profile_id" INTEGER NOT NULL,
  "user_id" INTEGER NOT NULL,
  "start_date" DATE NOT NULL,
  "end_date" DATE NOT NULL,
  "status" "vacation_period_status" NOT NULL DEFAULT 'ACTIVE',
  "notes" VARCHAR(300),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "vacation_period_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "chk_vacation_period_dates" CHECK ("end_date" >= "start_date"),
  CONSTRAINT "fk_vacation_period_employee_profile"
    FOREIGN KEY ("employee_profile_id") REFERENCES "employee_profile"("id")
    ON DELETE CASCADE ON UPDATE NO ACTION,
  CONSTRAINT "fk_vacation_period_user"
    FOREIGN KEY ("user_id") REFERENCES "usuarios"("id")
    ON DELETE CASCADE ON UPDATE NO ACTION
);

CREATE INDEX "idx_vacation_period_user_dates"
  ON "vacation_period"("user_id", "start_date", "end_date");

CREATE INDEX "idx_vacation_period_status"
  ON "vacation_period"("status");
