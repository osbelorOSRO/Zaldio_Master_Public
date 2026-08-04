-- DropTable: legado sin uso en el código
DROP TABLE IF EXISTS "transiciones_estados";

-- AlterTable: timestamps
ALTER TABLE "fca_app_config" ADD COLUMN IF NOT EXISTS "created_at" TIMESTAMP(6) DEFAULT CURRENT_TIMESTAMP;

ALTER TABLE "offers" ADD COLUMN IF NOT EXISTS "created_at" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "offers" ADD COLUMN IF NOT EXISTS "updated_at" TIMESTAMP(3);

ALTER TABLE "permiso" ADD COLUMN IF NOT EXISTS "actualizado_en" TIMESTAMP(6);
ALTER TABLE "permiso" ADD COLUMN IF NOT EXISTS "creado_en" TIMESTAMP(6) DEFAULT CURRENT_TIMESTAMP;

ALTER TABLE "points_level" ADD COLUMN IF NOT EXISTS "created_at" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "points_level" ADD COLUMN IF NOT EXISTS "updated_at" TIMESTAMP(3);

ALTER TABLE "precios_planes" ADD COLUMN IF NOT EXISTS "actualizado_en" TIMESTAMP(6);
ALTER TABLE "precios_planes" ADD COLUMN IF NOT EXISTS "creado_en" TIMESTAMP(6) DEFAULT CURRENT_TIMESTAMP;

ALTER TABLE "price_level" ADD COLUMN IF NOT EXISTS "created_at" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "price_level" ADD COLUMN IF NOT EXISTS "updated_at" TIMESTAMP(3);

ALTER TABLE "respuestas_rapidas" ADD COLUMN IF NOT EXISTS "actualizado_en" TIMESTAMP(6);
ALTER TABLE "respuestas_rapidas" ADD COLUMN IF NOT EXISTS "creado_en" TIMESTAMP(6) DEFAULT CURRENT_TIMESTAMP;

ALTER TABLE "rol_permiso" ADD COLUMN IF NOT EXISTS "creado_en" TIMESTAMP(6) DEFAULT CURRENT_TIMESTAMP;

ALTER TABLE "sesion" ADD COLUMN IF NOT EXISTS "actualizado_en" TIMESTAMP(6);
ALTER TABLE "sesion" ADD COLUMN IF NOT EXISTS "creado_en" TIMESTAMP(6) DEFAULT CURRENT_TIMESTAMP;

-- AddForeignKey: onDelete explícito (ya coincide con el comportamiento real de la BD; sesion pasa a Restrict)
ALTER TABLE "sesion" DROP CONSTRAINT IF EXISTS "sesion_usuarioId_fkey";
ALTER TABLE "sesion" ADD CONSTRAINT "sesion_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE "n8n_chat_history" DROP CONSTRAINT IF EXISTS "fk_n8n_chat_in_reply";
ALTER TABLE "n8n_chat_history" ADD CONSTRAINT "fk_n8n_chat_in_reply" FOREIGN KEY ("in_reply_to_external_event_id") REFERENCES "n8n_chat_history"("external_event_id") ON DELETE SET NULL ON UPDATE NO ACTION;

ALTER TABLE "sales_record" DROP CONSTRAINT IF EXISTS "sales_record_offer_id_fkey";
ALTER TABLE "sales_record" ADD CONSTRAINT "sales_record_offer_id_fkey" FOREIGN KEY ("offer_id") REFERENCES "offers"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE "lead_sales_analysis" DROP CONSTRAINT IF EXISTS "lead_sales_analysis_plan_fk";
ALTER TABLE "lead_sales_analysis" ADD CONSTRAINT "lead_sales_analysis_plan_fk" FOREIGN KEY ("plan_contracted") REFERENCES "precios_planes"("codigo") ON DELETE SET NULL ON UPDATE NO ACTION;

-- Refactor de dominio threads: PAUSED queda eliminado de thread_status y attention_mode.
-- Se migra el dato existente antes de agregar los CHECK constraints.
UPDATE "threads" SET "thread_status" = 'ARCHIVED', "archived_at" = COALESCE("archived_at", now()) WHERE "thread_status" = 'PAUSED';
UPDATE "threads" SET "attention_mode" = 'HUMAN' WHERE "attention_mode" = 'PAUSED';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'threads_thread_status_check'
  ) THEN
    ALTER TABLE "threads" ADD CONSTRAINT "threads_thread_status_check" CHECK ("thread_status" IN ('OPEN', 'ARCHIVED', 'CLOSED'));
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'threads_attention_mode_check'
  ) THEN
    ALTER TABLE "threads" ADD CONSTRAINT "threads_attention_mode_check" CHECK ("attention_mode" IN ('N8N', 'HUMAN', 'SYSTEM'));
  END IF;
END $$;
