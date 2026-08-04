-- A bare negative answer at the bootstrap classifier is ambiguous, not a
-- cancellation (diseno_tecnico_simplifica_v3.md 12.6.0).
UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  definition,
  '{nodes,inicio,transitions,CANCELLATION}',
  to_jsonb('pedir_clasificacion'::text),
  true
), updated_at = now()
WHERE flow_id = 'sin_clasificar' AND version = 1;
