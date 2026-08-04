CREATE TABLE IF NOT EXISTS conversation_memory_snapshots (
  session_id varchar(255) PRIMARY KEY,
  revision bigint NOT NULL DEFAULT 0,
  active_goal jsonb,
  known_data jsonb NOT NULL DEFAULT '{}'::jsonb,
  open_questions jsonb NOT NULL DEFAULT '[]'::jsonb,
  resolved_questions jsonb NOT NULL DEFAULT '[]'::jsonb,
  do_not_ask jsonb NOT NULL DEFAULT '[]'::jsonb,
  active_menu jsonb,
  pending_operation jsonb,
  last_resolution_id varchar(64),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT conversation_memory_revision_nonnegative CHECK (revision >= 0)
);

