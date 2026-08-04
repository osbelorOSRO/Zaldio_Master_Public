-- Bug encontrado en vivo, 2026-07-30: el cliente preguntó "¿cómo es eso de
-- restricción de permanencia, x que?" en vez de contestar sí/no a "¿quieres
-- continuar con la opción de línea nueva?" -- como ask_linea_nueva/
-- pp_ask_linea_nueva no aceptaban ningún evento de pregunta, el modelo
-- forzó esa respuesta como CONFIRMATION y avanzó como si el cliente hubiera
-- aceptado línea nueva sin haberlo hecho. El sistema nunca redacta una
-- explicación libre -- cualquier consulta real ahora deriva a un humano
-- (LOW_CONFIDENCE), la mención de equipo sigue interceptada por su propio
-- mecanismo ya existente.

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  jsonb_set(
    jsonb_set(
      jsonb_set(
        definition,
        '{nodes,ask_linea_nueva,acceptedEvents}',
        '["CONFIRMATION", "REJECTION", "CANCELLATION", "EXPLICIT_HANDOFF_REQUEST", "LATERAL_QUESTION", "AMBIGUOUS_INPUT"]'::jsonb,
        true
      ),
      '{nodes,ask_linea_nueva,equipoMencionNode}',
      '"equipo_mencion"'::jsonb,
      true
    ),
    '{nodes,ask_linea_nueva,transitions,LATERAL_QUESTION}',
    '"handoff_consulta_no_elegible"'::jsonb,
    true
  ),
  '{nodes,ask_linea_nueva,transitions,AMBIGUOUS_INPUT}',
  '"handoff_consulta_no_elegible"'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'portabilidad_postpago'
  AND status = 'published';

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  definition,
  '{nodes,handoff_consulta_no_elegible}',
  '{"type": "handoff", "reason": "LOW_CONFIDENCE"}'::jsonb,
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
        '{nodes,pp_ask_linea_nueva,acceptedEvents}',
        '["CONFIRMATION", "REJECTION", "CANCELLATION", "EXPLICIT_HANDOFF_REQUEST", "LATERAL_QUESTION", "AMBIGUOUS_INPUT"]'::jsonb,
        true
      ),
      '{nodes,pp_ask_linea_nueva,equipoMencionNode}',
      '"pp_equipo_mencion"'::jsonb,
      true
    ),
    '{nodes,pp_ask_linea_nueva,transitions,LATERAL_QUESTION}',
    '"pp_handoff_consulta_no_elegible"'::jsonb,
    true
  ),
  '{nodes,pp_ask_linea_nueva,transitions,AMBIGUOUS_INPUT}',
  '"pp_handoff_consulta_no_elegible"'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'portabilidad_prepago'
  AND status = 'published';

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  definition,
  '{nodes,pp_handoff_consulta_no_elegible}',
  '{"type": "handoff", "reason": "LOW_CONFIDENCE"}'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'portabilidad_prepago'
  AND status = 'published';
