-- Bug encontrado en vivo, 2026-07-31: la migración anterior (remove_slot_
-- candidate_from_llm_vocab) también había sacado CORRECTION del vocabulario
-- del LLM en estos 7 nodos, sin darse cuenta de que CORRECTION tiene un uso
-- legítimo real ahí (invalidar una evaluación ya en curso cuando el
-- cliente corrige explícitamente el RUT/teléfono que ya envió). Sin
-- SLOT_CANDIDATE disponible, el LLM empezó a reclasificar el reenvío de un
-- RUT válido (tras un intento inválido anterior) como CORRECTION, que
-- solo hace self-loop sin persistir nada -- y como CORRECTION supera en
-- precedencia a SLOT_CANDIDATE, esto colgaba la conversación en un bucle
-- infinito repitiendo la misma pregunta.
--
-- Fix real: CORRECTION vuelve al vocabulario (no es un cambio de flujo,
-- solo de datos), pero el motor (decision/engine.go, código, sin cambios
-- de flow_catalog) ahora solo lo honra para rut/telefono cuando hay una
-- evaluación activa que invalidar -- si no, cede paso al SLOT_CANDIDATE
-- del extractor determinístico.

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  jsonb_set(
    definition,
    '{nodes,captura_rut,acceptedEvents}',
    '["CORRECTION", "CANCELLATION", "LATERAL_QUESTION", "EXPLICIT_HANDOFF_REQUEST"]'::jsonb,
    true
  ),
  '{nodes,captura_telefonos,acceptedEvents}',
  '["CORRECTION", "CANCELLATION", "LATERAL_QUESTION", "EXPLICIT_HANDOFF_REQUEST"]'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'portabilidad_postpago'
  AND status = 'published';

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  definition,
  '{nodes,ln_captura_rut,acceptedEvents}',
  '["CORRECTION", "CANCELLATION", "LATERAL_QUESTION", "EXPLICIT_HANDOFF_REQUEST"]'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'linea_nueva'
  AND status = 'published';

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  jsonb_set(
    definition,
    '{nodes,pp_captura_rut,acceptedEvents}',
    '["CORRECTION", "CANCELLATION", "LATERAL_QUESTION", "EXPLICIT_HANDOFF_REQUEST"]'::jsonb,
    true
  ),
  '{nodes,pp_captura_telefonos,acceptedEvents}',
  '["CORRECTION", "CANCELLATION", "LATERAL_QUESTION", "EXPLICIT_HANDOFF_REQUEST"]'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'portabilidad_prepago'
  AND status = 'published';

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  jsonb_set(
    definition,
    '{nodes,salto_captura_rut,acceptedEvents}',
    '["CORRECTION", "CANCELLATION", "LATERAL_QUESTION", "EXPLICIT_HANDOFF_REQUEST"]'::jsonb,
    true
  ),
  '{nodes,salto_captura_numero,acceptedEvents}',
  '["CORRECTION", "REJECTION", "CANCELLATION", "LATERAL_QUESTION", "EXPLICIT_HANDOFF_REQUEST"]'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'salto_prepago'
  AND status = 'published';
