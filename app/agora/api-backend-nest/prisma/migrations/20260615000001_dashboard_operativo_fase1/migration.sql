-- CreateEnum
CREATE TYPE "lead_lost_at_stage" AS ENUM ('SYSTEM', 'N8N', 'HUMAN');

-- CreateEnum
CREATE TYPE "lead_lost_at_substage" AS ENUM ('QUEUE', 'ATTENTION');

-- AlterTable sales_record
ALTER TABLE "sales_record"
  ADD COLUMN "session_id" VARCHAR(255),
  ADD COLUMN "deleted_at" TIMESTAMPTZ(6);

-- CreateIndex
CREATE INDEX "idx_sale_record_session" ON "sales_record"("session_id");

-- CreateIndex
CREATE INDEX "idx_sale_record_deleted_at" ON "sales_record"("deleted_at");

-- AlterTable lead_sales_analysis
ALTER TABLE "lead_sales_analysis"
  ADD COLUMN "lost_at_stage" "lead_lost_at_stage",
  ADD COLUMN "lost_at_substage" "lead_lost_at_substage";
