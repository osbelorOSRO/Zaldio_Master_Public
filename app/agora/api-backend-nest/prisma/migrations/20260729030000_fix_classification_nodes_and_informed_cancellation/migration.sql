-- Dos desvíos pre-existentes entre simplifica_flow_catalog y el código Go,
-- encontrados por comparación byte a byte al verificar el trabajo de hoy
-- (2026-07-29), sin relación con los cambios de hoy pero corregidos ahora
-- a pedido del usuario ("ajusta con migracion como ya se han resuelto los
-- otros cambios").
--
-- === Parte 1: los 4 nodos de clasificación les faltaba CONFIRMATION/
--     REJECTION en la base (sí estaban en el Go) ===

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  jsonb_set(
    definition,
    '{nodes,clasificacion,acceptedEvents}',
    '["TRAMITE_INTENT", "CONFIRMATION", "REJECTION", "CANCELLATION", "EXPLICIT_HANDOFF_REQUEST", "LATERAL_QUESTION"]'::jsonb,
    true
  ),
  '{nodes,clasificacion,transitions}',
  (definition #> '{nodes,clasificacion,transitions}') || '{"CONFIRMATION": "captura_lineas", "REJECTION": "fallback_prepago"}'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'portabilidad_postpago'
  AND status = 'published';

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  jsonb_set(
    definition,
    '{nodes,ln_clasificacion,acceptedEvents}',
    '["TRAMITE_INTENT", "CONFIRMATION", "REJECTION", "CANCELLATION", "EXPLICIT_HANDOFF_REQUEST", "LATERAL_QUESTION"]'::jsonb,
    true
  ),
  '{nodes,ln_clasificacion,transitions}',
  (definition #> '{nodes,ln_clasificacion,transitions}') || '{"CONFIRMATION": "ln_captura_cantidad", "REJECTION": "ln_cancelado"}'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'linea_nueva'
  AND status = 'published';

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  jsonb_set(
    definition,
    '{nodes,salto_clasificacion,acceptedEvents}',
    '["TRAMITE_INTENT", "CONFIRMATION", "REJECTION", "CANCELLATION", "EXPLICIT_HANDOFF_REQUEST", "LATERAL_QUESTION"]'::jsonb,
    true
  ),
  '{nodes,salto_clasificacion,transitions}',
  (definition #> '{nodes,salto_clasificacion,transitions}') || '{"CONFIRMATION": "salto_captura_rut", "REJECTION": "salto_cancelado"}'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'salto_prepago'
  AND status = 'published';

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  jsonb_set(
    definition,
    '{nodes,pp_clasificacion,acceptedEvents}',
    '["TRAMITE_INTENT", "CONFIRMATION", "REJECTION", "CANCELLATION", "EXPLICIT_HANDOFF_REQUEST", "LATERAL_QUESTION"]'::jsonb,
    true
  ),
  '{nodes,pp_clasificacion,transitions}',
  (definition #> '{nodes,pp_clasificacion,transitions}') || '{"CONFIRMATION": "pp_captura_lineas", "REJECTION": "pp_cancelado"}'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'portabilidad_prepago'
  AND status = 'published';

-- === Parte 2: portabilidad_postpago -- nodo fallback_prepago faltante,
--     timeoutSeconds de wait_check2 (600 en la base, 300 en el Go) ===

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  definition,
  '{nodes,fallback_prepago}',
  '{
    "type": "action",
    "actions": [
      {"type": "RENDER_TEXT", "payload": {"textId": "postpago_fallback_prepago"}}
    ],
    "next": "pp_captura_lineas",
    "nextFlowId": "portabilidad_prepago"
  }'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'portabilidad_postpago'
  AND status = 'published';

-- === Parte 2b: present_offer le faltaba en el Go el segundo RENDER_TEXT
--     (postpago_eligible) que ya tenía la base -- respaldo estático,
--     reemplazado dinámicamente si precheck-service alguna vez manda
--     clientMessage para el caso elegible (hoy siempre None), mismo
--     mecanismo que no_elegible. ===

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  definition,
  '{nodes,present_offer,actions}',
  '[
    {"type": "PRESENT_OFFER", "payload": {"kind": "portabilidad"}},
    {"type": "RENDER_TEXT", "payload": {"textId": "postpago_eligible"}}
  ]'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'portabilidad_postpago'
  AND status = 'published';

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  definition,
  '{nodes,wait_check2,timeoutSeconds}',
  '300'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'portabilidad_postpago'
  AND status = 'published';

-- === Parte 3: cierre de cancelación informado (bug encontrado en vivo
--     2026-07-29, mismo hallazgo que no_elegible antes de su propio fix
--     2026-07-27): un NodeTerminal puro nunca emite ninguna acción, así
--     que cancelar cerraba mudo en 3 de los 4 trámites. portabilidad_postpago
--     ya tenía un arreglo puntual en la base (nodo "cancelado" con
--     RENDER_TEXT + nodo duplicado "notify_cancelado") que nunca se llevó
--     al Go ni a los otros 3 trámites -- se limpia el duplicado y se
--     unifica bajo el mismo textId compartido "cancelado_generico" (mismo
--     criterio que "equipo_mencion_texto").

-- portabilidad_postpago: ya tenía el split action->terminal, solo hay que
-- unificar el textId y limpiar el nodo duplicado notify_cancelado.
UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  definition,
  '{nodes,cancelado,actions,0,payload,textId}',
  '"cancelado_generico"'::jsonb,
  true
) #- '{nodes,notify_cancelado}',
updated_at = now()
WHERE flow_id = 'portabilidad_postpago'
  AND status = 'published';

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  definition,
  '{nodes,ask_linea_nueva,transitions,REJECTION}',
  '"cancelado"'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'portabilidad_postpago'
  AND status = 'published';

-- linea_nueva: ln_cancelado pasa de terminal puro a accion + terminal.
UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  jsonb_set(
    definition,
    '{nodes,ln_cancelado}',
    '{
      "type": "action",
      "actions": [
        {"type": "RENDER_TEXT", "payload": {"textId": "cancelado_generico"}}
      ],
      "next": "ln_terminal_cancelado"
    }'::jsonb,
    true
  ),
  '{nodes,ln_terminal_cancelado}',
  '{"terminalStatus": "CANCELLED", "type": "terminal"}'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'linea_nueva'
  AND status = 'published';

-- salto_prepago: salto_cancelado pasa de terminal puro a accion + terminal.
UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  jsonb_set(
    definition,
    '{nodes,salto_cancelado}',
    '{
      "type": "action",
      "actions": [
        {"type": "RENDER_TEXT", "payload": {"textId": "cancelado_generico"}}
      ],
      "next": "salto_terminal_cancelado"
    }'::jsonb,
    true
  ),
  '{nodes,salto_terminal_cancelado}',
  '{"terminalStatus": "CANCELLED", "type": "terminal"}'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'salto_prepago'
  AND status = 'published';

-- portabilidad_prepago: pp_cancelado pasa de terminal puro a accion + terminal.
UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  jsonb_set(
    definition,
    '{nodes,pp_cancelado}',
    '{
      "type": "action",
      "actions": [
        {"type": "RENDER_TEXT", "payload": {"textId": "cancelado_generico"}}
      ],
      "next": "pp_terminal_cancelado"
    }'::jsonb,
    true
  ),
  '{nodes,pp_terminal_cancelado}',
  '{"terminalStatus": "CANCELLED", "type": "terminal"}'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'portabilidad_prepago'
  AND status = 'published';

-- === Catálogo de textos: cancelado_generico (compartido entre los 4
--     trámites, mismo criterio que equipo_mencion_texto) ===

INSERT INTO simplifica_text_catalog (text_id, version, content, status, created_at, updated_at)
VALUES
  ('cancelado_generico', 1, 'Entendido, doy por cerrada tu atención, muchas gracias por escribirnos.', 'published', now(), now())
ON CONFLICT (text_id, version) DO UPDATE SET
  content = EXCLUDED.content,
  status = 'published',
  updated_at = now();
