ALTER TABLE stage_templates ADD COLUMN IF NOT EXISTS thread_flow VARCHAR(32) NULL;
ALTER TABLE stage_templates ADD COLUMN IF NOT EXISTS flow_order SMALLINT NULL;
CREATE INDEX IF NOT EXISTS idx_stage_templates_thread_flow ON stage_templates(thread_flow, flow_order) WHERE activo = true;
