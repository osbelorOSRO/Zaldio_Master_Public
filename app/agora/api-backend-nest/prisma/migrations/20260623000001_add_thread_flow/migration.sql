ALTER TABLE threads ADD COLUMN IF NOT EXISTS thread_flow VARCHAR(32) NULL;
CREATE INDEX IF NOT EXISTS idx_threads_thread_flow ON threads(thread_flow);
