ALTER TABLE conversational_turn_runs
  ADD COLUMN IF NOT EXISTS resolution_id varchar(80),
  ADD COLUMN IF NOT EXISTS resolution_fingerprint varchar(80);

CREATE INDEX IF NOT EXISTS conversational_turn_runs_resolution_idx
  ON conversational_turn_runs (session_id, resolution_id)
  WHERE resolution_id IS NOT NULL;
