-- salto_prepago: si el cliente no puede dar el número prepago Movistar
-- (salto_captura_numero) hasta ahora no había ningún evento para eso —
-- REJECTION no estaba aceptado ahí, así que "no tengo ese número" caía sin
-- clasificar. Feedback en vivo del usuario, 2026-07-30: se pregunta si ya
-- activó el chip. "Sí" (lo activó, se le olvidó el número) -> deriva a un
-- humano (mismo motivo/texto que salto_handoff_linea_no_confirmada, sin
-- duplicar). "No" (nunca lo activó) -> cross-flow directo al primer paso
-- de chip_activacion (chip_paso1).

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  jsonb_set(
    jsonb_set(
      definition,
      '{nodes,salto_captura_numero,acceptedEvents}',
      '["SLOT_CANDIDATE", "CORRECTION", "REJECTION", "CANCELLATION", "LATERAL_QUESTION", "EXPLICIT_HANDOFF_REQUEST"]'::jsonb,
      true
    ),
    '{nodes,salto_captura_numero,transitions,REJECTION}',
    '"salto_pregunta_activacion"'::jsonb,
    true
  ),
  '{nodes,salto_pregunta_activacion}',
  '{
    "type": "question",
    "promptTextId": "salto_pregunta_activacion",
    "acceptedEvents": ["CONFIRMATION", "REJECTION", "CANCELLATION", "EXPLICIT_HANDOFF_REQUEST"],
    "transitions": {
      "CONFIRMATION": "salto_handoff_numero_olvidado",
      "REJECTION": "salto_deriva_chip_activacion",
      "CANCELLATION": "salto_cancelado",
      "EXPLICIT_HANDOFF_REQUEST": "salto_handoff_directo"
    }
  }'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'salto_prepago'
  AND status = 'published';

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  jsonb_set(
    definition,
    '{nodes,salto_handoff_numero_olvidado}',
    '{"type": "handoff", "reason": "OUT_OF_SCOPE"}'::jsonb,
    true
  ),
  '{nodes,salto_deriva_chip_activacion}',
  '{
    "type": "action",
    "actions": [
      {"type": "RENDER_TEXT", "payload": {"textId": "salto_deriva_chip_activacion_texto"}}
    ],
    "next": "chip_paso1",
    "nextFlowId": "chip_activacion"
  }'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'salto_prepago'
  AND status = 'published';

INSERT INTO simplifica_text_catalog (text_id, version, content, status, created_at, updated_at)
VALUES
  ('salto_pregunta_activacion', 1, '¿Ya has activado tu chip prepago Movistar?', 'published', now(), now()),
  ('salto_deriva_chip_activacion_texto', 1, 'Entendido, vamos a activar tu chip primero.', 'published', now(), now())
ON CONFLICT (text_id, version) DO UPDATE SET
  content = EXCLUDED.content,
  status = 'published',
  updated_at = now();
