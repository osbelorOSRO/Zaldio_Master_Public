ALTER TABLE conversational_turn_runs
  ADD COLUMN IF NOT EXISTS turn_id varchar(64),
  ADD COLUMN IF NOT EXISTS attempt_id uuid,
  ADD COLUMN IF NOT EXISTS trigger_type varchar(40),
  ADD COLUMN IF NOT EXISTS context_fingerprint varchar(80),
  ADD COLUMN IF NOT EXISTS resolver_version varchar(80),
  ADD COLUMN IF NOT EXISTS lease_owner varchar(120),
  ADD COLUMN IF NOT EXISTS lease_expires_at timestamptz;

CREATE UNIQUE INDEX IF NOT EXISTS conversational_turn_runs_turn_id_uq
  ON conversational_turn_runs (turn_id)
  WHERE turn_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS conversational_turn_runs_active_lease_idx
  ON conversational_turn_runs (session_id, lease_expires_at)
  WHERE lease_expires_at IS NOT NULL;

CREATE TABLE IF NOT EXISTS conversation_session_leases (
  session_id varchar(255) PRIMARY KEY,
  turn_id varchar(64) NOT NULL,
  lease_owner varchar(120) NOT NULL,
  lease_expires_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS conversation_session_leases_expiry_idx
  ON conversation_session_leases (lease_expires_at);

