-- CreateTable: employee_vacation_legal_period
CREATE TABLE "employee_vacation_legal_period" (
    "id" SERIAL NOT NULL,
    "employee_profile_id" INTEGER NOT NULL,
    "period_start" DATE NOT NULL,
    "period_end" DATE NOT NULL,
    "total_days" INTEGER NOT NULL DEFAULT 15,
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "employee_vacation_legal_period_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "idx_vacation_legal_period_profile_start" ON "employee_vacation_legal_period"("employee_profile_id", "period_start");

-- AddForeignKey
ALTER TABLE "employee_vacation_legal_period" ADD CONSTRAINT "fk_vacation_legal_period_employee_profile"
    FOREIGN KEY ("employee_profile_id") REFERENCES "employee_profile"("id")
    ON DELETE CASCADE ON UPDATE NO ACTION;

-- CreateTable: employee_vacation_request
CREATE TABLE "employee_vacation_request" (
    "id" SERIAL NOT NULL,
    "legal_period_id" INTEGER NOT NULL,
    "employee_profile_id" INTEGER NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "working_days_count" INTEGER NOT NULL,
    "status" "vacation_period_status" NOT NULL DEFAULT 'ACTIVE',
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "employee_vacation_request_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "idx_vacation_request_legal_period" ON "employee_vacation_request"("legal_period_id");
CREATE INDEX "idx_vacation_request_employee_dates" ON "employee_vacation_request"("employee_profile_id", "start_date");

-- AddForeignKey
ALTER TABLE "employee_vacation_request" ADD CONSTRAINT "fk_vacation_request_legal_period"
    FOREIGN KEY ("legal_period_id") REFERENCES "employee_vacation_legal_period"("id")
    ON DELETE CASCADE ON UPDATE NO ACTION;

ALTER TABLE "employee_vacation_request" ADD CONSTRAINT "fk_vacation_request_employee_profile"
    FOREIGN KEY ("employee_profile_id") REFERENCES "employee_profile"("id")
    ON DELETE CASCADE ON UPDATE NO ACTION;
