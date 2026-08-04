-- Rediseño de salto_prepago (2026-07-28, feedback en vivo del usuario):
-- Check 1 (RUT) y Check 2 (línea) pasan de un solo envío combinado a dos
-- envíos separados, cada uno apenas se tiene el dato que necesita — Check 1
-- apenas se captura el RUT, Check 2 apenas se captura el número. La
-- confirmación de chip físico se mueve a después de que el cliente acepta
-- la oferta (no se puede meter entre el check de línea y la oferta porque
-- el pipeline solo precarga los candidatos de oferta cuando un nodo que
-- presenta oferta se alcanza directo desde el callback de un
-- wait_external). Check 1 no elegible ahora informa el motivo real
-- (clientMessage armado por precheck-service, resolve_salto_rut_reason)
-- antes de cerrar — antes caía directo a un terminal mudo, sin ningún
-- mensaje al cliente.
--
-- Contraparte de simplifica-service's internal/flows/salto_prepago.go
-- (mismo cambio, mismos nodos) — ver ese archivo para el diagrama completo.

-- === salto_persist_rut: ahora sigue a Check 1, no directo al número ===

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  definition,
  '{nodes,salto_persist_rut,next}',
  '"salto_request_check1"'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'salto_prepago'
  AND status = 'published';

-- === Nuevos nodos: Check 1 (RUT solo) ===

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  definition,
  '{nodes,salto_request_check1}',
  '{
    "type": "action",
    "actions": [
      {"type": "REQUEST_EVALUATION", "payload": {"checkType": "salto_rut", "stageActual": "check_salto_rut"}}
    ],
    "next": "salto_wait_check1"
  }'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'salto_prepago'
  AND status = 'published';

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  definition,
  '{nodes,salto_wait_check1}',
  '{
    "type": "wait_external",
    "awaitsEvents": ["EVALUATION_COMPLETED", "EVALUATION_FAILED", "EVALUATION_TIMED_OUT"],
    "timeoutSeconds": 300,
    "onTimeout": "salto_handoff_tecnico",
    "checksEligibility": true,
    "eligibilityFailNode": "salto_rut_no_elegible",
    "transitions": {
      "EVALUATION_COMPLETED": "salto_captura_numero",
      "EVALUATION_FAILED": "salto_rut_no_elegible",
      "EVALUATION_TIMED_OUT": "salto_handoff_tecnico"
    }
  }'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'salto_prepago'
  AND status = 'published';

-- === Nuevo nodo: RUT no elegible informado (antes caía mudo a un terminal) ===

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  definition,
  '{nodes,salto_rut_no_elegible}',
  '{
    "type": "action",
    "actions": [
      {"type": "RENDER_TEXT", "payload": {"textId": "salto_no_elegible_generico"}}
    ],
    "next": "salto_no_elegible"
  }'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'salto_prepago'
  AND status = 'published';

-- === salto_persist_numero: ahora sigue a Check 2, no directo al chip ===

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  definition,
  '{nodes,salto_persist_numero,next}',
  '"salto_request_check2"'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'salto_prepago'
  AND status = 'published';

-- === Renombrar salto_request_evaluacion -> salto_request_check2 (mismo contenido) ===

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  definition,
  '{nodes,salto_request_check2}',
  '{
    "type": "action",
    "actions": [
      {"type": "REQUEST_EVALUATION", "payload": {"checkType": "salto_rut_linea", "stageActual": "check_salto_rut_linea"}}
    ],
    "next": "salto_wait_check2"
  }'::jsonb,
  true
) #- '{nodes,salto_request_evaluacion}',
updated_at = now()
WHERE flow_id = 'salto_prepago'
  AND status = 'published';

-- === Renombrar salto_wait_evaluacion -> salto_wait_check2 (EVALUATION_FAILED
--     ahora informa el motivo en vez de cerrar mudo; EVALUATION_COMPLETED
--     sigue yendo directo a salto_present_offer, sin cambios) ===

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  definition,
  '{nodes,salto_wait_check2}',
  '{
    "type": "wait_external",
    "awaitsEvents": ["EVALUATION_COMPLETED", "EVALUATION_FAILED", "EVALUATION_TIMED_OUT"],
    "timeoutSeconds": 300,
    "onTimeout": "salto_handoff_tecnico",
    "checksLineConfirmation": true,
    "lineConfirmationFailNode": "salto_handoff_linea_no_confirmada",
    "transitions": {
      "EVALUATION_COMPLETED": "salto_present_offer",
      "EVALUATION_FAILED": "salto_rut_no_elegible",
      "EVALUATION_TIMED_OUT": "salto_handoff_tecnico"
    }
  }'::jsonb,
  true
) #- '{nodes,salto_wait_evaluacion}',
updated_at = now()
WHERE flow_id = 'salto_prepago'
  AND status = 'published';

-- === salto_confirma_sim: ahora se llega desde salto_offer_close (aceptó la
--     oferta), ya no desde salto_persist_numero; confirma va a salto_acepta,
--     ya no a lanzar el check (los dos checks ya corrieron) ===

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  definition,
  '{nodes,salto_confirma_sim,transitions,CONFIRMATION}',
  '"salto_acepta"'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'salto_prepago'
  AND status = 'published';

-- === salto_offer_close: aceptar la oferta ahora pregunta por el chip físico
--     antes de confirmar la venta, no salta directo a salto_acepta ===

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  definition,
  '{nodes,salto_offer_close,transitions,CONFIRMATION}',
  '"salto_confirma_sim"'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'salto_prepago'
  AND status = 'published';

-- === Catálogo de textos: respaldo estático para salto_rut_no_elegible (en
--     la práctica siempre se reemplaza por el clientMessage dinámico que
--     manda precheck-service) ===

INSERT INTO simplifica_text_catalog (text_id, version, content, status, created_at, updated_at)
VALUES
  ('salto_no_elegible_generico', 1, 'Lamentablemente no podemos continuar con la solicitud de plan para salto prepago Movistar en este momento.', 'published', now(), now())
ON CONFLICT (text_id, version) DO UPDATE SET
  content = EXCLUDED.content,
  status = 'published',
  updated_at = now();
