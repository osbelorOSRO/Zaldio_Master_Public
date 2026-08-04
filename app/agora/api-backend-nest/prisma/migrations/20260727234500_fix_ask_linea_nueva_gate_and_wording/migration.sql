-- Bug encontrado en vivo 2026-07-27: el fallback a línea nueva (portabilidad
-- postpago Y prepago) cruzaba de flujo automáticamente sin preguntarle antes
-- al cliente si quería esa opción — el nodo de pregunta (ask_linea_nueva)
-- existía en postpago pero estaba huérfano (nada apuntaba a él), y no
-- existía en absoluto para prepago. Además: la pregunta debe ser la ÚNICA
-- cosa que se pregunta en ese turno saliente — el mensaje informativo del
-- fallback (con o sin el clientMessage real de precheck) y la pregunta de
-- ask_linea_nueva ya no comparten el mismo textId (uno es texto, el otro
-- pregunta explícita), evitando dos preguntas juntas en el mismo turno.
--
-- Contraparte de simplifica-service's internal/flows/postpago.go +
-- internal/flows/portabilidad_prepago.go (mismo cambio, mismos nodos).

-- === Postpago: reconectar fallback_linea_nueva -> ask_linea_nueva -> crossflow ===

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  definition,
  '{nodes,fallback_linea_nueva,next}',
  '"ask_linea_nueva"'::jsonb,
  true
) #- '{nodes,fallback_linea_nueva,nextFlowId}',
updated_at = now()
WHERE flow_id = 'portabilidad_postpago'
  AND status = 'published';

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  jsonb_set(
    definition,
    '{nodes,ask_linea_nueva,promptTextId}',
    '"postpago_ask_linea_nueva"'::jsonb,
    true
  ),
  '{nodes,ask_linea_nueva,transitions,CONFIRMATION}',
  '"fallback_linea_nueva_crossflow"'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'portabilidad_postpago'
  AND status = 'published';

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  definition,
  '{nodes,fallback_linea_nueva_crossflow}',
  '{
    "type": "action",
    "actions": [
      {"type": "RENDER_TEXT", "payload": {"textId": "postpago_fallback_linea_nueva"}}
    ],
    "next": "ln_captura_cantidad_con_rut",
    "nextFlowId": "linea_nueva"
  }'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'portabilidad_postpago'
  AND status = 'published';

-- === Prepago: mismo patrón, todo nuevo (nunca existió) ===

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  definition,
  '{nodes,pp_fallback_linea_nueva,next}',
  '"pp_ask_linea_nueva"'::jsonb,
  true
) #- '{nodes,pp_fallback_linea_nueva,nextFlowId}',
updated_at = now()
WHERE flow_id = 'portabilidad_prepago'
  AND status = 'published';

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  definition,
  '{nodes,pp_ask_linea_nueva}',
  '{
    "type": "question",
    "promptTextId": "pp_ask_linea_nueva",
    "acceptedEvents": ["CONFIRMATION", "REJECTION", "CANCELLATION"],
    "transitions": {
      "CONFIRMATION": "pp_fallback_linea_nueva_crossflow",
      "REJECTION": "pp_cancelado",
      "CANCELLATION": "pp_cancelado"
    }
  }'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'portabilidad_prepago'
  AND status = 'published';

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  definition,
  '{nodes,pp_fallback_linea_nueva_crossflow}',
  '{
    "type": "action",
    "actions": [
      {"type": "RENDER_TEXT", "payload": {"textId": "prepago_fallback_linea_nueva"}}
    ],
    "next": "ln_captura_cantidad_con_rut",
    "nextFlowId": "linea_nueva"
  }'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'portabilidad_prepago'
  AND status = 'published';

-- === Catálogo de textos: la pregunta explícita, separada del mensaje informativo ===

INSERT INTO simplifica_text_catalog (text_id, version, content, status, created_at, updated_at)
VALUES
  ('postpago_ask_linea_nueva', 1, '¿Quieres continuar con la opción de línea nueva?', 'published', now(), now()),
  ('pp_ask_linea_nueva', 1, '¿Quieres continuar con la opción de línea nueva?', 'published', now(), now())
ON CONFLICT (text_id, version) DO UPDATE SET
  content = EXCLUDED.content,
  status = 'published',
  updated_at = now();
