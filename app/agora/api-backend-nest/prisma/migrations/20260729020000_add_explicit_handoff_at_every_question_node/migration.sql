-- Bug encontrado en vivo 2026-07-29 (mismo hallazgo que la migracion
-- 20260729010000, extendido tras auditar TODOS los nodos de pregunta de
-- los 4 tramites comerciales): EXPLICIT_HANDOFF_REQUEST solo estaba en los
-- nodos de clasificacion y de cierre de oferta -- cada nodo de captura
-- (RUT, telefono, cantidad de lineas) y cada confirmacion secundaria
-- (ask_linea_nueva, equipo_mencion_confirm, condiciones_envio) tambien
-- carecia de el, contradiciendo el diseno (SS12.8: transversal, disponible
-- en cualquier etapa). Contraparte de simplifica-service (mismo dia).

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  jsonb_set(
    definition,
    '{nodes,captura_lineas,acceptedEvents}',
    '["FOCUS_ANSWER", "CANCELLATION", "LATERAL_QUESTION", "EXPLICIT_HANDOFF_REQUEST"]'::jsonb,
    true
  ),
  '{nodes,captura_lineas,transitions,EXPLICIT_HANDOFF_REQUEST}',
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
    '{nodes,captura_rut,acceptedEvents}',
    '["SLOT_CANDIDATE", "CORRECTION", "CANCELLATION", "LATERAL_QUESTION", "EXPLICIT_HANDOFF_REQUEST"]'::jsonb,
    true
  ),
  '{nodes,captura_rut,transitions,EXPLICIT_HANDOFF_REQUEST}',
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
    '{nodes,captura_telefonos,acceptedEvents}',
    '["SLOT_CANDIDATE", "CORRECTION", "CANCELLATION", "LATERAL_QUESTION", "EXPLICIT_HANDOFF_REQUEST"]'::jsonb,
    true
  ),
  '{nodes,captura_telefonos,transitions,EXPLICIT_HANDOFF_REQUEST}',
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
    '{nodes,ask_linea_nueva,acceptedEvents}',
    '["CONFIRMATION", "REJECTION", "CANCELLATION", "EXPLICIT_HANDOFF_REQUEST"]'::jsonb,
    true
  ),
  '{nodes,ask_linea_nueva,transitions,EXPLICIT_HANDOFF_REQUEST}',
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
    '{nodes,equipo_mencion_confirm,acceptedEvents}',
    '["CONFIRMATION", "REJECTION", "EXPLICIT_HANDOFF_REQUEST"]'::jsonb,
    true
  ),
  '{nodes,equipo_mencion_confirm,transitions,EXPLICIT_HANDOFF_REQUEST}',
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
    '{nodes,ln_captura_rut,acceptedEvents}',
    '["SLOT_CANDIDATE", "CORRECTION", "CANCELLATION", "LATERAL_QUESTION", "EXPLICIT_HANDOFF_REQUEST"]'::jsonb,
    true
  ),
  '{nodes,ln_captura_rut,transitions,EXPLICIT_HANDOFF_REQUEST}',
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
    '{nodes,ln_captura_cantidad,acceptedEvents}',
    '["FOCUS_ANSWER", "CANCELLATION", "LATERAL_QUESTION", "EXPLICIT_HANDOFF_REQUEST"]'::jsonb,
    true
  ),
  '{nodes,ln_captura_cantidad,transitions,EXPLICIT_HANDOFF_REQUEST}',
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
    '{nodes,ln_captura_cantidad_con_rut,acceptedEvents}',
    '["FOCUS_ANSWER", "CANCELLATION", "LATERAL_QUESTION", "EXPLICIT_HANDOFF_REQUEST"]'::jsonb,
    true
  ),
  '{nodes,ln_captura_cantidad_con_rut,transitions,EXPLICIT_HANDOFF_REQUEST}',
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
    '{nodes,ln_condiciones_envio,acceptedEvents}',
    '["CONFIRMATION", "REJECTION", "LATERAL_QUESTION", "EXPLICIT_HANDOFF_REQUEST"]'::jsonb,
    true
  ),
  '{nodes,ln_condiciones_envio,transitions,EXPLICIT_HANDOFF_REQUEST}',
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
    '{nodes,ln_equipo_mencion_confirm,acceptedEvents}',
    '["CONFIRMATION", "REJECTION", "EXPLICIT_HANDOFF_REQUEST"]'::jsonb,
    true
  ),
  '{nodes,ln_equipo_mencion_confirm,transitions,EXPLICIT_HANDOFF_REQUEST}',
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
    '{nodes,salto_captura_rut,acceptedEvents}',
    '["SLOT_CANDIDATE", "CORRECTION", "CANCELLATION", "LATERAL_QUESTION", "EXPLICIT_HANDOFF_REQUEST"]'::jsonb,
    true
  ),
  '{nodes,salto_captura_rut,transitions,EXPLICIT_HANDOFF_REQUEST}',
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
    '{nodes,salto_captura_numero,acceptedEvents}',
    '["SLOT_CANDIDATE", "CORRECTION", "CANCELLATION", "LATERAL_QUESTION", "EXPLICIT_HANDOFF_REQUEST"]'::jsonb,
    true
  ),
  '{nodes,salto_captura_numero,transitions,EXPLICIT_HANDOFF_REQUEST}',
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
    '{nodes,salto_confirma_sim,acceptedEvents}',
    '["CONFIRMATION", "REJECTION", "CANCELLATION", "LATERAL_QUESTION", "EXPLICIT_HANDOFF_REQUEST"]'::jsonb,
    true
  ),
  '{nodes,salto_confirma_sim,transitions,EXPLICIT_HANDOFF_REQUEST}',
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
    '{nodes,salto_equipo_mencion_confirm,acceptedEvents}',
    '["CONFIRMATION", "REJECTION", "EXPLICIT_HANDOFF_REQUEST"]'::jsonb,
    true
  ),
  '{nodes,salto_equipo_mencion_confirm,transitions,EXPLICIT_HANDOFF_REQUEST}',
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
    '{nodes,pp_captura_lineas,acceptedEvents}',
    '["FOCUS_ANSWER", "CANCELLATION", "LATERAL_QUESTION", "EXPLICIT_HANDOFF_REQUEST"]'::jsonb,
    true
  ),
  '{nodes,pp_captura_lineas,transitions,EXPLICIT_HANDOFF_REQUEST}',
  '"pp_handoff_directo"'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'portabilidad_prepago'
  AND status = 'published';

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  jsonb_set(
    definition,
    '{nodes,pp_captura_rut,acceptedEvents}',
    '["SLOT_CANDIDATE", "CORRECTION", "CANCELLATION", "LATERAL_QUESTION", "EXPLICIT_HANDOFF_REQUEST"]'::jsonb,
    true
  ),
  '{nodes,pp_captura_rut,transitions,EXPLICIT_HANDOFF_REQUEST}',
  '"pp_handoff_directo"'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'portabilidad_prepago'
  AND status = 'published';

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  jsonb_set(
    definition,
    '{nodes,pp_captura_telefonos,acceptedEvents}',
    '["SLOT_CANDIDATE", "CORRECTION", "CANCELLATION", "LATERAL_QUESTION", "EXPLICIT_HANDOFF_REQUEST"]'::jsonb,
    true
  ),
  '{nodes,pp_captura_telefonos,transitions,EXPLICIT_HANDOFF_REQUEST}',
  '"pp_handoff_directo"'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'portabilidad_prepago'
  AND status = 'published';

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  jsonb_set(
    definition,
    '{nodes,pp_ask_linea_nueva,acceptedEvents}',
    '["CONFIRMATION", "REJECTION", "CANCELLATION", "EXPLICIT_HANDOFF_REQUEST"]'::jsonb,
    true
  ),
  '{nodes,pp_ask_linea_nueva,transitions,EXPLICIT_HANDOFF_REQUEST}',
  '"pp_handoff_directo"'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'portabilidad_prepago'
  AND status = 'published';

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  jsonb_set(
    definition,
    '{nodes,pp_equipo_mencion_confirm,acceptedEvents}',
    '["CONFIRMATION", "REJECTION", "EXPLICIT_HANDOFF_REQUEST"]'::jsonb,
    true
  ),
  '{nodes,pp_equipo_mencion_confirm,transitions,EXPLICIT_HANDOFF_REQUEST}',
  '"pp_handoff_directo"'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'portabilidad_prepago'
  AND status = 'published';
