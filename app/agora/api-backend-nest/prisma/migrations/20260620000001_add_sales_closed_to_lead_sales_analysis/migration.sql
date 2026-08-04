-- AlterTable lead_sales_analysis
ALTER TABLE "lead_sales_analysis"
  ADD COLUMN "sales_closed" BOOLEAN NOT NULL DEFAULT false;
