CREATE TEMP TABLE migration_blocked_source AS
WITH blocked_candidate AS (
  SELECT id
  FROM lifecycle_transition_rules
  WHERE target_state = 'BLOCKED'::actor_state
    AND is_active = true
  ORDER BY priority ASC, id ASC
  LIMIT 1
),
new_candidate AS (
  SELECT id
  FROM lifecycle_transition_rules
  WHERE target_state = 'NEW'::actor_state
    AND is_active = true
  ORDER BY priority ASC, id ASC
  LIMIT 1
)
SELECT id
FROM blocked_candidate

UNION ALL

SELECT id
FROM new_candidate
WHERE NOT EXISTS (
  SELECT 1
  FROM blocked_candidate
);

UPDATE lifecycle_transition_rules
SET
  target_state = 'QUALIFIED'::actor_state,
  score_operator = 'gte'::score_operator,
  required_current_state = NULL,
  priority = 1,
  is_active = true,
  description = CONCAT('Score >= ', score_threshold, ' → QUALIFIED')
WHERE target_state = 'QUALIFIED'::actor_state;

UPDATE lifecycle_transition_rules
SET
  target_state = 'BLOCKED'::actor_state,
  score_operator = 'lt'::score_operator,
  score_threshold = 0,
  required_current_state = NULL,
  priority = 2,
  is_active = true,
  description = 'Score < 0 → BLOCKED'
WHERE id IN (
  SELECT id
  FROM migration_blocked_source
);

UPDATE lifecycle_transition_rules
SET
  is_active = false,
  description = 'Deprecated bootstrap NEW row'
WHERE target_state = 'NEW'::actor_state
  AND id NOT IN (
    SELECT id
    FROM migration_blocked_source
  );

INSERT INTO lifecycle_transition_rules (
  id,
  target_state,
  score_operator,
  score_threshold,
  required_current_state,
  priority,
  is_active,
  description
)
SELECT
  gen_random_uuid(),
  'BLOCKED'::actor_state,
  'lt'::score_operator,
  0,
  NULL,
  2,
  true,
  'Score < 0 → BLOCKED'
WHERE NOT EXISTS (
  SELECT 1
  FROM lifecycle_transition_rules
  WHERE target_state = 'BLOCKED'::actor_state
    AND is_active = true
);

UPDATE lifecycle_transition_rules
SET
  target_state = 'CHURNED'::actor_state,
  score_operator = NULL,
  score_threshold = NULL,
  required_current_state = NULL,
  priority = 3,
  is_active = true,
  description = 'Fallback → CHURNED'
WHERE target_state = 'CHURNED'::actor_state;

INSERT INTO lifecycle_transition_rules (
  id,
  target_state,
  score_operator,
  score_threshold,
  required_current_state,
  priority,
  is_active,
  description
)
SELECT
  gen_random_uuid(),
  'CHURNED'::actor_state,
  NULL,
  NULL,
  NULL,
  3,
  true,
  'Fallback → CHURNED'
WHERE NOT EXISTS (
  SELECT 1
  FROM lifecycle_transition_rules
  WHERE target_state = 'CHURNED'::actor_state
    AND is_active = true
);

DROP TABLE migration_blocked_source;
