CREATE TABLE IF NOT EXISTS commercial_checks (
  commercial_check_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id varchar(255) NOT NULL,
  check_type varchar(20) NOT NULL CHECK (check_type IN ('rut', 'lineas')),
  subject jsonb NOT NULL DEFAULT '{}'::jsonb,
  precheck_job_id varchar(120),
  status varchar(20) CHECK (status IS NULL OR status IN ('queued', 'processing', 'completed', 'error', 'timeout')),
  stage_actual varchar(64) NOT NULL,
  nuevo_stage varchar(64),
  result jsonb,
  idempotency_key varchar(180),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz
);

CREATE UNIQUE INDEX IF NOT EXISTS commercial_checks_idempotency_key_uq
  ON commercial_checks (idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS commercial_checks_precheck_job_type_uq
  ON commercial_checks (precheck_job_id, check_type)
  WHERE precheck_job_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS commercial_checks_session_type_updated_idx
  ON commercial_checks (session_id, check_type, updated_at DESC);

CREATE TABLE IF NOT EXISTS conversational_turn_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id varchar(180) NOT NULL UNIQUE,
  session_id varchar(255) NOT NULL,
  thread_version integer NOT NULL,
  message_id varchar(255) NOT NULL,
  rag_turn_request jsonb NOT NULL,
  turn_interpretation jsonb,
  context_delta jsonb,
  policy_decision jsonb,
  orchestration_envelope jsonb,
  execution_plan jsonb,
  validation jsonb,
  status varchar(32) NOT NULL DEFAULT 'received',
  error_code varchar(120),
  error_message text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS conversational_turn_runs_session_created_idx
  ON conversational_turn_runs (session_id, created_at DESC);

CREATE INDEX IF NOT EXISTS conversational_turn_runs_message_idx
  ON conversational_turn_runs (session_id, message_id);

CREATE TABLE IF NOT EXISTS conversational_command_results (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  command_result_id varchar(180) NOT NULL UNIQUE,
  request_id varchar(180) NOT NULL,
  session_id varchar(255) NOT NULL,
  command_id varchar(180) NOT NULL,
  command_type varchar(80) NOT NULL,
  status varchar(32) NOT NULL,
  result jsonb,
  error_code varchar(120),
  error_message text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS conversational_command_results_request_idx
  ON conversational_command_results (request_id, command_id);
