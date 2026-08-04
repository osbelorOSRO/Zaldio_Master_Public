-- Línea nueva: corregir orden funcional de captura sin romper fallback.
--
-- Orden requerido para entrada directa:
--   confirmación de línea nueva
--   → preguntar cantidad de líneas
--   → persistir cantidad_lineas
--   → preguntar RUT
--   → persistir RUT
--   → solicitar evaluación de habilitación
--
-- Orden requerido para fallback desde portabilidad/prepago:
--   RUT ya capturado en el trámite anterior
--   → preguntar cantidad de líneas nuevas
--   → persistir cantidad_lineas
--   → solicitar evaluación de habilitación
--
-- Antes el flujo preguntaba RUT primero y luego cantidad; además el nodo de
-- cantidad disparaba la evaluación directamente. Eso deja la evaluación
-- acoplada a un estado incompleto si se invierte solo la primera transición.

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  jsonb_set(
    jsonb_set(
      jsonb_set(
        jsonb_set(
          definition,
          '{nodes,ln_clasificacion,transitions,TRAMITE_INTENT}',
          '"ln_captura_cantidad"'::jsonb,
          true
        ),
        '{nodes,ln_captura_cantidad,transitions,FOCUS_ANSWER}',
        '"ln_persist_cantidad"'::jsonb,
        true
      ),
      '{nodes,ln_persist_cantidad}',
      '{
        "type": "action",
        "actions": [
          {
            "type": "PERSIST_SLOT",
            "payload": { "slotType": "cantidad_lineas" }
          }
        ],
        "next": "ln_captura_rut"
      }'::jsonb,
      true
    ),
    '{nodes,ln_persist_rut,next}',
    '"ln_request_habilitacion"'::jsonb,
    true
  ),
  '{nodes,ln_request_habilitacion,actions}',
  '[
    {
      "type": "REQUEST_EVALUATION",
      "payload": {
        "checkType": "habilitacion",
        "stageActual": "check_habilitacion"
      }
    }
  ]'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'linea_nueva'
  AND status = 'published';

-- Entry point específico para fallback con RUT ya capturado. Usa el mismo
-- texto de cantidad, pero después de persistir cantidad_lineas salta directo
-- a habilitación.
UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  jsonb_set(
    definition,
    '{nodes,ln_captura_cantidad_con_rut}',
    '{
      "type": "question",
      "promptTextId": "ln_captura_cantidad",
      "acceptedEvents": ["FOCUS_ANSWER", "CANCELLATION", "LATERAL_QUESTION"],
      "equipoMencionNode": "ln_equipo_mencion",
      "transitions": {
        "FOCUS_ANSWER": "ln_persist_cantidad_con_rut",
        "CANCELLATION": "ln_cancelado",
        "LATERAL_QUESTION": "ln_captura_cantidad_con_rut"
      }
    }'::jsonb,
    true
  ),
  '{nodes,ln_persist_cantidad_con_rut}',
  '{
    "type": "action",
    "actions": [
      {
        "type": "PERSIST_SLOT",
        "payload": { "slotType": "cantidad_lineas" }
      }
    ],
    "next": "ln_request_habilitacion"
  }'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'linea_nueva'
  AND status = 'published';

-- Fallback postpago: en algunas bases el action cross-flow quedó como
-- fallback_linea_nueva; en otras existe fallback_linea_nueva_crossflow.
-- Ambos deben aterrizar en el entrypoint con RUT ya capturado.
UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  jsonb_set(
    definition,
    '{nodes,fallback_linea_nueva,next}',
    '"ln_captura_cantidad_con_rut"'::jsonb,
    true
  ),
  '{nodes,fallback_linea_nueva_crossflow,next}',
  '"ln_captura_cantidad_con_rut"'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'portabilidad_postpago'
  AND status = 'published';

-- Fallback prepago.
UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  definition,
  '{nodes,pp_fallback_linea_nueva,next}',
  '"ln_captura_cantidad_con_rut"'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'portabilidad_prepago'
  AND status = 'published';
