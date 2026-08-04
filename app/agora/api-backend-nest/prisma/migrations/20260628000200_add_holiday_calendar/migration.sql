CREATE TYPE "holiday_type" AS ENUM (
  'PUBLIC',
  'RELIGIOUS',
  'COMPANY',
  'OTHER'
);

CREATE TABLE "holiday_calendar" (
  "id" SERIAL NOT NULL,
  "date" DATE NOT NULL,
  "year" SMALLINT NOT NULL,
  "name" VARCHAR(160) NOT NULL,
  "type" "holiday_type" NOT NULL DEFAULT 'PUBLIC',
  "paid" BOOLEAN NOT NULL DEFAULT true,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "source_label" VARCHAR(120),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "holiday_calendar_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "chk_holiday_calendar_year_matches_date" CHECK ("year" = EXTRACT(YEAR FROM "date")::SMALLINT)
);

CREATE UNIQUE INDEX "holiday_calendar_date_key"
  ON "holiday_calendar"("date");

CREATE INDEX "idx_holiday_calendar_year_active"
  ON "holiday_calendar"("year", "active");

CREATE INDEX "idx_holiday_calendar_date"
  ON "holiday_calendar"("date");
