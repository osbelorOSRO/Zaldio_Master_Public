-- Actualizar flujo portabilidad_postpago: persist_rut → request_check1 (antes captura_telefonos)
-- y wait_check1.EVALUATION_COMPLETED → captura_telefonos (antes request_check2).
UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  jsonb_set(
    definition,
    '{nodes,persist_rut,next}',
    '"request_check1"'
  ),
  '{nodes,wait_check1,transitions,EVALUATION_COMPLETED}',
  '"captura_telefonos"'
)
WHERE flow_id = 'portabilidad_postpago' AND status = 'published';
