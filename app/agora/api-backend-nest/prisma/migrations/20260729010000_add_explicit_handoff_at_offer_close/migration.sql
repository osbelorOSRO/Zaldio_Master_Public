-- Bug encontrado en vivo 2026-07-29: el nodo de cierre de oferta
-- (offer_close/ln_offer_close/salto_offer_close/pp_offer_close) nunca
-- incluyó EXPLICIT_HANDOFF_REQUEST en acceptedEvents en ninguno de los 4
-- trámites comerciales — contradice el propio diseño
-- (diseno_tecnico_simplifica_v3.md §12.8: "solicitud de handoff explícita
-- ... transversal, disponible en cualquier etapa de todo el guión"). Un
-- cliente que pedía hablar con un humano justo en el cierre de oferta no
-- podía ser clasificado así en absoluto — el schema JSON del intérprete se
-- arma a partir de acceptedEvents, así que EXPLICIT_HANDOFF_REQUEST ni
-- siquiera era una salida legal ahí.
--
-- Contraparte de simplifica-service's internal/flows/postpago.go,
-- salto_prepago.go y portabilidad_prepago.go (mismo cambio, mismos nodos).

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  jsonb_set(
    definition,
    '{nodes,offer_close,acceptedEvents}',
    '["CONFIRMATION","REJECTION","CANCELLATION","LATERAL_QUESTION","EXPLICIT_HANDOFF_REQUEST"]'::jsonb,
    true
  ),
  '{nodes,offer_close,transitions,EXPLICIT_HANDOFF_REQUEST}',
  '"handoff_directo"'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'portabilidad_postpago'
  AND status = 'published';

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  jsonb_set(
    definition,
    '{nodes,ln_offer_close,acceptedEvents}',
    '["CONFIRMATION","REJECTION","CANCELLATION","LATERAL_QUESTION","EXPLICIT_HANDOFF_REQUEST"]'::jsonb,
    true
  ),
  '{nodes,ln_offer_close,transitions,EXPLICIT_HANDOFF_REQUEST}',
  '"ln_handoff_directo"'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'linea_nueva'
  AND status = 'published';

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  jsonb_set(
    definition,
    '{nodes,salto_offer_close,acceptedEvents}',
    '["CONFIRMATION","REJECTION","CANCELLATION","LATERAL_QUESTION","EXPLICIT_HANDOFF_REQUEST"]'::jsonb,
    true
  ),
  '{nodes,salto_offer_close,transitions,EXPLICIT_HANDOFF_REQUEST}',
  '"salto_handoff_directo"'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'salto_prepago'
  AND status = 'published';

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  jsonb_set(
    definition,
    '{nodes,pp_offer_close,acceptedEvents}',
    '["CONFIRMATION","REJECTION","CANCELLATION","LATERAL_QUESTION","EXPLICIT_HANDOFF_REQUEST"]'::jsonb,
    true
  ),
  '{nodes,pp_offer_close,transitions,EXPLICIT_HANDOFF_REQUEST}',
  '"pp_handoff_directo"'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'portabilidad_prepago'
  AND status = 'published';
