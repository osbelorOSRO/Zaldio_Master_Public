-- Árbol de clasificación ante inicio ambiguo (feedback en vivo del usuario,
-- 2026-07-30, ej. "quiero ese plan" sin más contexto): clasificacion's
-- propio REJECTION ya no salta directo a asumir portabilidad_prepago
-- (fallback_prepago) — encadena 3 preguntas binarias más que cubren
-- exhaustivamente las 5 categorías posibles (portabilidad_postpago ya
-- cubierta, línea_nueva, portabilidad_prepago, salto_prepago, cambio_plan).
-- El árbol siempre termina en un trámite real; el único handoff legítimo es
-- una respuesta que no es ni sí ni no (AMBIGUOUS_INPUT/LATERAL_QUESTION
-- fuera de "equipo"). CANCELLATION deliberadamente no está en el vocabulario
-- de ninguna de las 3 preguntas nuevas.

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  definition,
  '{nodes,clasificacion,transitions,REJECTION}',
  '"pregunta_linea_nueva"'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'portabilidad_postpago'
  AND status = 'published';

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  jsonb_set(
    jsonb_set(
      jsonb_set(
        definition,
        '{nodes,pregunta_linea_nueva}',
        '{
          "type": "question",
          "promptTextId": "pregunta_linea_nueva",
          "acceptedEvents": ["CONFIRMATION", "REJECTION", "EXPLICIT_HANDOFF_REQUEST", "AMBIGUOUS_INPUT", "LATERAL_QUESTION"],
          "equipoMencionNode": "equipo_mencion",
          "transitions": {
            "CONFIRMATION": "deriva_linea_nueva_confirmada",
            "REJECTION": "pregunta_ya_movistar",
            "EXPLICIT_HANDOFF_REQUEST": "handoff_directo",
            "AMBIGUOUS_INPUT": "handoff_clasificacion_ambigua",
            "LATERAL_QUESTION": "handoff_clasificacion_ambigua"
          }
        }'::jsonb,
        true
      ),
      '{nodes,deriva_linea_nueva_confirmada}',
      '{
        "type": "action",
        "actions": [
          {"type": "RENDER_TEXT", "payload": {"textId": "deriva_linea_nueva_confirmada_texto"}}
        ],
        "next": "ln_captura_cantidad",
        "nextFlowId": "linea_nueva"
      }'::jsonb,
      true
    ),
    '{nodes,pregunta_ya_movistar}',
    '{
      "type": "question",
      "promptTextId": "pregunta_ya_movistar",
      "acceptedEvents": ["CONFIRMATION", "REJECTION", "EXPLICIT_HANDOFF_REQUEST", "AMBIGUOUS_INPUT", "LATERAL_QUESTION"],
      "equipoMencionNode": "equipo_mencion",
      "transitions": {
        "CONFIRMATION": "pregunta_prepago_movistar",
        "REJECTION": "fallback_prepago",
        "EXPLICIT_HANDOFF_REQUEST": "handoff_directo",
        "AMBIGUOUS_INPUT": "handoff_clasificacion_ambigua",
        "LATERAL_QUESTION": "handoff_clasificacion_ambigua"
      }
    }'::jsonb,
    true
  ),
  '{nodes,pregunta_prepago_movistar}',
  '{
    "type": "question",
    "promptTextId": "pregunta_prepago_movistar",
    "acceptedEvents": ["CONFIRMATION", "REJECTION", "EXPLICIT_HANDOFF_REQUEST", "AMBIGUOUS_INPUT", "LATERAL_QUESTION"],
    "equipoMencionNode": "equipo_mencion",
    "transitions": {
      "CONFIRMATION": "deriva_salto_prepago_confirmado",
      "REJECTION": "already_movistar_active_crossflow",
      "EXPLICIT_HANDOFF_REQUEST": "handoff_directo",
      "AMBIGUOUS_INPUT": "handoff_clasificacion_ambigua",
      "LATERAL_QUESTION": "handoff_clasificacion_ambigua"
    }
  }'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'portabilidad_postpago'
  AND status = 'published';

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  jsonb_set(
    definition,
    '{nodes,deriva_salto_prepago_confirmado}',
    '{
      "type": "action",
      "actions": [
        {"type": "RENDER_TEXT", "payload": {"textId": "deriva_salto_prepago_confirmado_texto"}}
      ],
      "next": "salto_captura_rut",
      "nextFlowId": "salto_prepago"
    }'::jsonb,
    true
  ),
  '{nodes,handoff_clasificacion_ambigua}',
  '{"type": "handoff", "reason": "LOW_CONFIDENCE"}'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'portabilidad_postpago'
  AND status = 'published';

INSERT INTO simplifica_text_catalog (text_id, version, content, status, created_at, updated_at)
VALUES
  ('pregunta_linea_nueva', 1, '¿Quieres plan con línea nueva?', 'published', now(), now()),
  ('pregunta_ya_movistar', 1, '¿El número con el que quieres contratar ya es Movistar?', 'published', now(), now()),
  ('pregunta_prepago_movistar', 1, '¿Quieres contratar con un prepago Movistar?', 'published', now(), now()),
  ('deriva_linea_nueva_confirmada_texto', 1, 'Entendido, vamos con línea nueva entonces.', 'published', now(), now()),
  ('deriva_salto_prepago_confirmado_texto', 1, 'Entendido, sigamos con ese número entonces.', 'published', now(), now())
ON CONFLICT (text_id, version) DO UPDATE SET
  content = EXCLUDED.content,
  status = 'published',
  updated_at = now();
