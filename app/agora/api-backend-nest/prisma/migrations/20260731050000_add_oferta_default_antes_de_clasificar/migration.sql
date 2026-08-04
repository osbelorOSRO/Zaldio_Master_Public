-- Feature diseñada en vivo por el usuario 2026-07-31: "consulta de oferta
-- antes de clasificar". Un cliente que pregunta por planes/precios/ofertas
-- antes de declarar cualquier trámite ("de qué consta el plan de 5990",
-- "qué ofertas buenas tiene", "quiero un plan barato") recibe de inmediato
-- el plan "gancho" default P030 (Plan 5G Libre 200 GB, $5.990, 1 línea —
-- código real elegido por el usuario del catálogo) en vez de la pregunta
-- genérica de clasificación, gestionado con la MISMA maquinaria de
-- negociación de oferta que usan los 4 trámites reales:
--   - Sí, avanzo -> vuelve al árbol de clasificación normal desde su
--     primera pregunta (clasificacion, portabilidad_postpago), sin
--     saltarse nada.
--   - No -> handoff directo, sin negociación.
--   - Duda/pregunta sobre el plan -> negociación completa (contraoferta/
--     defensa/escalamiento a la 2ª vez sin resolver — mismo motor que
--     resuelve objeciones de REJECTION en los 4 trámites reales, ahora
--     también disparado por LATERAL_QUESTION, ver decision/engine.go).
--   - Ambigüedad -> N-P04's "2ª ambigüedad seguida" (máximo 2 intentos,
--     después delega) — mecanismo documentado desde sprints tempranos
--     (redisinfra.CounterAmbiguousTurn) pero nunca antes conectado a un
--     nodo real.
--
-- Verificado byte a byte contra flowvalidate.Encode(flows.SinClasificar())
-- antes de aplicar.

INSERT INTO simplifica_text_catalog (text_id, version, content, status, created_at, updated_at)
VALUES
  ('oferta_default_cierre', 1, '¿Quieres avanzar con esta oferta?', 'published', now(), now())
ON CONFLICT (text_id, version) DO UPDATE SET
  content = EXCLUDED.content,
  status = 'published',
  updated_at = now();

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  definition,
  '{nodes,inicio,offerInquiryNode}',
  '"presenta_oferta_default"'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'sin_clasificar'
  AND status = 'published';

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  definition,
  '{nodes,presenta_oferta_default}',
  '{
    "type": "action",
    "actions": [
      {"type": "PRESENT_OFFER", "payload": {"kind": "portabilidad"}}
    ],
    "offerKind": "portabilidad",
    "presentsFixedOfferCode": "P030",
    "next": "oferta_default_close"
  }'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'sin_clasificar'
  AND status = 'published';

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  definition,
  '{nodes,oferta_default_close}',
  '{
    "type": "question",
    "promptTextId": "oferta_default_cierre",
    "negotiatesOffer": true,
    "offerKind": "portabilidad",
    "acceptedEvents": ["CONFIRMATION", "REJECTION", "CANCELLATION", "LATERAL_QUESTION", "AMBIGUOUS_INPUT", "EXPLICIT_HANDOFF_REQUEST"],
    "ambiguityEscalateNode": "handoff_oferta_ambigua",
    "transitions": {
      "CONFIRMATION": "acepta_oferta_default_avanza",
      "REJECTION": "handoff_directo",
      "CANCELLATION": "cancelado_oferta_default",
      "LATERAL_QUESTION": "resolve_oferta_objection",
      "AMBIGUOUS_INPUT": "oferta_default_close",
      "EXPLICIT_HANDOFF_REQUEST": "handoff_directo"
    }
  }'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'sin_clasificar'
  AND status = 'published';

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  definition,
  '{nodes,acepta_oferta_default_avanza}',
  '{
    "type": "action",
    "next": "clasificacion",
    "nextFlowId": "portabilidad_postpago"
  }'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'sin_clasificar'
  AND status = 'published';

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  definition,
  '{nodes,resolve_oferta_objection}',
  '{
    "type": "action",
    "resolvesObjection": true,
    "offerKind": "portabilidad",
    "escalateNode": "handoff_oferta_objecion",
    "next": "oferta_default_close"
  }'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'sin_clasificar'
  AND status = 'published';

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  definition,
  '{nodes,cancelado_oferta_default}',
  '{
    "type": "action",
    "actions": [
      {"type": "RENDER_TEXT", "payload": {"textId": "cancelado_generico"}}
    ],
    "next": "terminal_cancelado_oferta_default"
  }'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'sin_clasificar'
  AND status = 'published';

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  definition,
  '{nodes,terminal_cancelado_oferta_default}',
  '{"type": "terminal", "terminalStatus": "CANCELLED"}'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'sin_clasificar'
  AND status = 'published';

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  definition,
  '{nodes,handoff_oferta_objecion}',
  '{"type": "handoff", "reason": "LOW_CONFIDENCE"}'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'sin_clasificar'
  AND status = 'published';

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  definition,
  '{nodes,handoff_oferta_ambigua}',
  '{"type": "handoff", "reason": "LOW_CONFIDENCE"}'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'sin_clasificar'
  AND status = 'published';
