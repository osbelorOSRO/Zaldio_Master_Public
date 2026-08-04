-- AlterTable
ALTER TABLE "threads" ADD COLUMN     "fca_session_id" VARCHAR(64);

-- CreateTable
CREATE TABLE "fca_session" (
    "id" TEXT NOT NULL,
    "session_key" VARCHAR(64) NOT NULL,
    "display_name" TEXT,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "fb_user_id" TEXT,
    "fb_user_name" TEXT,
    "app_state" TEXT,
    "updated_at" TIMESTAMP(6) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "fca_session_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "fca_session_session_key_key" ON "fca_session"("session_key");

-- CreateIndex
CREATE INDEX "idx_threads_fca_session_id" ON "threads"("fca_session_id");

