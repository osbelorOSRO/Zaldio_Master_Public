-- Portabilidad postpago/prepago: un Check 1/Check 2 puede volver de precheck
-- con evaluationStatus "completed" (el job terminó) Y businessOutcome
-- "not_eligible" (el RUT/línea no es elegible) al mismo tiempo — el webhook
-- real deriva EVALUATION_COMPLETED/FAILED solo de evaluationStatus, nunca de
-- businessOutcome. Bug encontrado en vivo 2026-07-27: portabilidad_prepago
-- presentó una oferta real para una línea con restricción de permanencia
-- (evaluationStatus completed + businessOutcome not_eligible + clientMessage
-- explicando el motivo) porque el redirect que debía atraparlo comparaba
-- contra los nombres de nodo pelados de postpago ("captura_telefonos"/
-- "present_offer"), que nunca matchean los de prepago
-- ("pp_captura_telefonos"/"pp_present_offer"). Reemplazado por un campo
-- declarado en cada nodo wait_external — mismo mecanismo que
-- checksCreditLimit/checksLineConfirmation, ya usados en línea nueva/salto
-- de prepago.
--
-- Contraparte de simplifica-service's internal/domain/decision/engine.go +
-- internal/flows/postpago.go + internal/flows/portabilidad_prepago.go
-- (mismo cambio, mismos campos, mismos valores).

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  jsonb_set(
    definition,
    '{nodes,wait_check1,checksEligibility}',
    'true'::jsonb,
    true
  ),
  '{nodes,wait_check1,eligibilityFailNode}',
  '"no_elegible"'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'portabilidad_postpago'
  AND status = 'published';

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  jsonb_set(
    definition,
    '{nodes,wait_check2,checksEligibility}',
    'true'::jsonb,
    true
  ),
  '{nodes,wait_check2,eligibilityFailNode}',
  '"fallback_linea_nueva"'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'portabilidad_postpago'
  AND status = 'published';

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  jsonb_set(
    definition,
    '{nodes,pp_wait_check1,checksEligibility}',
    'true'::jsonb,
    true
  ),
  '{nodes,pp_wait_check1,eligibilityFailNode}',
  '"pp_no_elegible"'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'portabilidad_prepago'
  AND status = 'published';

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  jsonb_set(
    definition,
    '{nodes,pp_wait_check2,checksEligibility}',
    'true'::jsonb,
    true
  ),
  '{nodes,pp_wait_check2,eligibilityFailNode}',
  '"pp_fallback_linea_nueva"'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'portabilidad_prepago'
  AND status = 'published';
