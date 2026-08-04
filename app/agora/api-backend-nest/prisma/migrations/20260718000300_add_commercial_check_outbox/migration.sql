ALTER TABLE commercial_checks
  ADD COLUMN IF NOT EXISTS operation_mode varchar(40);

CREATE TABLE IF NOT EXISTS automation_outbox (
  event_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type varchar(80) NOT NULL,
  aggregate_id varchar(255) NOT NULL,
  session_id varchar(255) NOT NULL,
  payload jsonb NOT NULL,
  payload_fingerprint varchar(64) NOT NULL,
  status varchar(20) NOT NULL DEFAULT 'pending',
  attempts integer NOT NULL DEFAULT 0,
  available_at timestamptz NOT NULL DEFAULT now(),
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT automation_outbox_status_check
    CHECK (status IN ('pending', 'published', 'failed')),
  CONSTRAINT automation_outbox_attempts_nonnegative CHECK (attempts >= 0)
);

CREATE UNIQUE INDEX IF NOT EXISTS automation_outbox_event_payload_uq
  ON automation_outbox (event_type, aggregate_id, payload_fingerprint);

CREATE INDEX IF NOT EXISTS automation_outbox_pending_idx
  ON automation_outbox (available_at, created_at)
  WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS automation_outbox_session_idx
  ON automation_outbox (session_id, created_at DESC);

