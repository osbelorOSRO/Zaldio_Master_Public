-- Fix global de clasificación (feedback en vivo del usuario, 2026-07-29/30):
-- un REJECTION en la pregunta de clasificación de cada trámite NO significa
-- que el cliente quiere cancelar -- significa que esa hipótesis puntual no
-- corresponde a su realidad, y el sistema debe intentar otra. Antes,
-- salto_clasificacion/pp_clasificacion/ln_clasificacion cerraban directo a
-- su propio *_cancelado ante cualquier REJECTION. Ahora redirigen a
-- portabilidad_postpago:clasificacion (la pregunta más amplia de las
-- cuatro), mismo patrón cross-flow que fallback_prepago ya usaba desde
-- antes. CANCELLATION (el cliente sí quiere terminar todo) sigue cerrando
-- de inmediato, sin cambios.

-- === salto_prepago: salto_clasificacion.REJECTION -> salto_fallback_postpago ===

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  jsonb_set(
    definition,
    '{nodes,salto_clasificacion,transitions,REJECTION}',
    '"salto_fallback_postpago"'::jsonb,
    true
  ),
  '{nodes,salto_fallback_postpago}',
  '{
    "type": "action",
    "actions": [
      {"type": "RENDER_TEXT", "payload": {"textId": "fallback_postpago_generico"}}
    ],
    "next": "clasificacion",
    "nextFlowId": "portabilidad_postpago"
  }'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'salto_prepago'
  AND status = 'published';

-- === linea_nueva: ln_clasificacion.REJECTION -> ln_fallback_postpago ===

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  jsonb_set(
    definition,
    '{nodes,ln_clasificacion,transitions,REJECTION}',
    '"ln_fallback_postpago"'::jsonb,
    true
  ),
  '{nodes,ln_fallback_postpago}',
  '{
    "type": "action",
    "actions": [
      {"type": "RENDER_TEXT", "payload": {"textId": "fallback_postpago_generico"}}
    ],
    "next": "clasificacion",
    "nextFlowId": "portabilidad_postpago"
  }'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'linea_nueva'
  AND status = 'published';

-- === portabilidad_prepago: pp_clasificacion.REJECTION -> pp_fallback_postpago ===
-- pp_clasificacion solo se alcanza por entrada directa (fallback_prepago,
-- desde postpago_clasificacion, siempre salta derecho a pp_captura_lineas,
-- nunca pasa por acá) -- sin riesgo de ciclo: un "No" repetido acá vuelve a
-- postpago:clasificacion, cuyo propio REJECTION avanza a fallback_prepago
-- directo a pp_captura_lineas, nunca de vuelta a este nodo.

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  jsonb_set(
    definition,
    '{nodes,pp_clasificacion,transitions,REJECTION}',
    '"pp_fallback_postpago"'::jsonb,
    true
  ),
  '{nodes,pp_fallback_postpago}',
  '{
    "type": "action",
    "actions": [
      {"type": "RENDER_TEXT", "payload": {"textId": "fallback_postpago_generico"}}
    ],
    "next": "clasificacion",
    "nextFlowId": "portabilidad_postpago"
  }'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'portabilidad_prepago'
  AND status = 'published';

-- === portabilidad_prepago: pp_captura_lineas -- fin de la cadena de
--     reclasificación automática (llega acá vía fallback_prepago SIN
--     confirmación explícita de "sí, es prepago de otra compañía", solo
--     por descarte). Un REJECTION acá significa que ya se agotó cada
--     hipótesis automática del árbol de clasificación -- pero un REJECTION
--     TAMPOCO es CANCELLATION acá: el cliente no dijo que quiere
--     abandonar, el sistema es el que no pudo identificar el trámite. Se
--     escala a un humano (LOW_CONFIDENCE), mismo motivo que
--     resolve_objection ya usa para escalar tras un REJECTION que no puede
--     resolver automáticamente. ===

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  jsonb_set(
    jsonb_set(
      definition,
      '{nodes,pp_captura_lineas,acceptedEvents}',
      '["FOCUS_ANSWER", "REJECTION", "CANCELLATION", "LATERAL_QUESTION", "EXPLICIT_HANDOFF_REQUEST"]'::jsonb,
      true
    ),
    '{nodes,pp_captura_lineas,transitions,REJECTION}',
    '"pp_handoff_clasificacion"'::jsonb,
    true
  ),
  '{nodes,pp_handoff_clasificacion}',
  '{"type": "handoff", "reason": "LOW_CONFIDENCE"}'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'portabilidad_prepago'
  AND status = 'published';

-- === Catálogo de textos: fallback_postpago_generico (compartido entre los
--     3 nodos *_fallback_postpago nuevos -- un solo textId genérico, mismo
--     criterio que cancelado_generico/equipo_mencion_texto) ===

INSERT INTO simplifica_text_catalog (text_id, version, content, status, created_at, updated_at)
VALUES
  ('fallback_postpago_generico', 1, 'Entendido, probemos por otro lado.', 'published', now(), now())
ON CONFLICT (text_id, version) DO UPDATE SET
  content = EXCLUDED.content,
  status = 'published',
  updated_at = now();
