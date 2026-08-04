-- Historial de etapas conversacionales por thread.
-- Cada fila representa una etapa por la que pasó o está pasando el thread.
CREATE TABLE "thread_stage_history" (
  "id"              BIGSERIAL     NOT NULL,
  "session_id"      VARCHAR(255)  NOT NULL,
  "stage"           VARCHAR(64)   NOT NULL,
  "nota"            TEXT,
  "selected_option" VARCHAR(128),
  "next_stage"      VARCHAR(64),
  "action"          VARCHAR(32)   NOT NULL DEFAULT 'avanzar',
  "status"          VARCHAR(32)   NOT NULL DEFAULT 'pendiente',
  "created_by"      INTEGER,
  "created_at"      TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at"      TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "thread_stage_history_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "idx_thread_stage_history_session"        ON "thread_stage_history"("session_id");
CREATE INDEX "idx_thread_stage_history_session_status" ON "thread_stage_history"("session_id", "status");
