-- AlterTable
ALTER TABLE "public"."precios_planes" ADD COLUMN IF NOT EXISTS "duracion_precio" TEXT DEFAULT '6 meses';
ALTER TABLE "public"."precios_planes" ADD COLUMN IF NOT EXISTS "gigas" INTEGER;
ALTER TABLE "public"."precios_planes" ADD COLUMN IF NOT EXISTS "minutos" TEXT;
ALTER TABLE "public"."precios_planes" ADD COLUMN IF NOT EXISTS "roaming" TEXT;
ALTER TABLE "public"."precios_planes" ADD COLUMN IF NOT EXISTS "tiene_redes_libres" BOOLEAN DEFAULT false;

-- AlterTable
ALTER TABLE "public"."stage_templates" ADD COLUMN IF NOT EXISTS "accion" VARCHAR(32);
ALTER TABLE "public"."stage_templates" ADD COLUMN IF NOT EXISTS "decision" VARCHAR(32);
ALTER TABLE "public"."stage_templates" ADD COLUMN IF NOT EXISTS "factible" BOOLEAN;
ALTER TABLE "public"."stage_templates" ADD COLUMN IF NOT EXISTS "modo_default" VARCHAR(64);

-- AlterTable
ALTER TABLE "public"."threads" ADD COLUMN IF NOT EXISTS "assigned_at" TIMESTAMPTZ(6);
ALTER TABLE "public"."threads" ADD COLUMN IF NOT EXISTS "assigned_user_id" INTEGER;
ALTER TABLE "public"."threads" ADD COLUMN IF NOT EXISTS "assignment_source" VARCHAR(32);
ALTER TABLE "public"."threads" ADD COLUMN IF NOT EXISTS "last_assigned_user_id" INTEGER;
ALTER TABLE "public"."threads" ADD COLUMN IF NOT EXISTS "queue_entered_at" TIMESTAMPTZ(6);

-- CreateTable
CREATE TABLE IF NOT EXISTS "public"."thread_assignment_cursor" (
    "scope_key" VARCHAR(255) NOT NULL,
    "last_user_id" INTEGER NOT NULL,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "thread_assignment_cursor_pkey" PRIMARY KEY ("scope_key")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "public"."thread_assignment_schedule" (
    "id" BIGSERIAL NOT NULL,
    "weekday" SMALLINT NOT NULL,
    "start_time" TIME(6) NOT NULL,
    "end_time" TIME(6) NOT NULL,
    "is_enabled" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "thread_assignment_schedule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "public"."thread_assignment_settings" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "mode" VARCHAR(30) NOT NULL,
    "assignment_scope" VARCHAR(30) NOT NULL,
    "allow_reassignment" BOOLEAN NOT NULL DEFAULT true,
    "auto_assign_on_human" BOOLEAN NOT NULL DEFAULT true,
    "sticky_assignment" BOOLEAN NOT NULL DEFAULT false,
    "timezone" VARCHAR(120) NOT NULL DEFAULT 'America/Santiago',
    "max_open_threads_per_user" INTEGER,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "queue_warning_minutes" INTEGER NOT NULL DEFAULT 10,
    "queue_critical_minutes" INTEGER NOT NULL DEFAULT 30,

    CONSTRAINT "thread_assignment_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "public"."user_phone_access" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" INTEGER NOT NULL,
    "phone" VARCHAR(50) NOT NULL,
    "label" VARCHAR(120),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_phone_access_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "idx_thread_assignment_schedule_weekday" ON "public"."thread_assignment_schedule"("weekday" ASC, "start_time" ASC);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "idx_user_phone_access_phone" ON "public"."user_phone_access"("phone" ASC);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "idx_user_phone_access_user_id" ON "public"."user_phone_access"("user_id" ASC);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "user_phone_access_user_id_phone_key" ON "public"."user_phone_access"("user_id" ASC, "phone" ASC);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "idx_threads_assignment_queue" ON "public"."threads"("attention_mode" ASC, "assigned_user_id" ASC, "queue_entered_at" DESC);
