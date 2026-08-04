-- Portabilidad prepago: Check 1 (RUT) debe correr antes de pedir el
-- teléfono, no después (bug encontrado en vivo 2026-07-27: el flujo pedía
-- RUT y teléfono ANTES de validar Check 1, saltándose el gate de
-- elegibilidad por RUT). Mismo orden que portabilidad_postpago desde
-- 20260725220125_update_portabilidad_postpago_flow_v2:
--   persist_rut -> request_check1 -> wait_check1
--     -> [EVALUATION_COMPLETED] -> captura_telefonos -> persist_telefono
--     -> request_check2
--
-- Contraparte de simplifica-service's internal/flows/portabilidad_prepago.go
-- (mismo cambio, mismos 3 campos, mismos valores).

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  jsonb_set(
    jsonb_set(
      definition,
      '{nodes,pp_persist_rut,next}',
      '"pp_request_check1"'::jsonb,
      true
    ),
    '{nodes,pp_wait_check1,transitions,EVALUATION_COMPLETED}',
    '"pp_captura_telefonos"'::jsonb,
    true
  ),
  '{nodes,pp_persist_telefono,next}',
  '"pp_request_check2"'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'portabilidad_prepago'
  AND status = 'published';
