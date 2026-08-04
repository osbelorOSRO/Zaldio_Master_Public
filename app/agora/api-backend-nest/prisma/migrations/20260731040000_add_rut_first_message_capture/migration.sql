-- Feature diseñada en vivo por el usuario 2026-07-31: "cliente entrega el
-- rut en el inicio". Un cliente cuyo primer mensaje es un RUT válido (sin
-- ningún trámite mencionado aún) lo tenía descartado silenciosamente --
-- sin_clasificar's "inicio" nunca ruteaba SLOT_CANDIDATE en absoluto.
-- Ahora se captura de inmediato y se re-pregunta la clasificación (mismo
-- texto "postpago_clasificacion" de siempre), y cuando el árbol de
-- clasificación finalmente aterriza en cualquiera de los 4 comerciales, su
-- propio captura_rut jamás vuelve a pedirlo -- salta directo a Check 1 en
-- el mismo turno (conversation.Node.SkipIfRUTKnownNext, decision/engine.go's
-- effectiveTransitions).
--
-- Un RUT inválido en el primer mensaje reutiliza el mismo short-circuit
-- determinístico a nivel de pipeline.go que cualquier otro captura_rut
-- (2026-07-31, "no confiar en el LLM para validar RUT") -- no requiere
-- ningún cambio adicional en este catálogo.

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  jsonb_set(
    definition,
    '{nodes,inicio,transitions,SLOT_CANDIDATE}',
    '"persist_rut_temprano"'::jsonb,
    true
  ),
  '{nodes,persist_rut_temprano}',
  '{
    "type": "action",
    "actions": [
      {"type": "PERSIST_SLOT", "payload": {"slotType": "rut"}}
    ],
    "next": "pedir_clasificacion"
  }'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'sin_clasificar'
  AND status = 'published';

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  definition,
  '{nodes,captura_rut,skipIfRutKnownNext}',
  '"request_check1"'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'portabilidad_postpago'
  AND status = 'published';

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  definition,
  '{nodes,ln_captura_rut,skipIfRutKnownNext}',
  '"ln_request_habilitacion"'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'linea_nueva'
  AND status = 'published';

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  definition,
  '{nodes,pp_captura_rut,skipIfRutKnownNext}',
  '"pp_request_check1"'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'portabilidad_prepago'
  AND status = 'published';

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  definition,
  '{nodes,salto_captura_rut,skipIfRutKnownNext}',
  '"salto_request_check1"'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'salto_prepago'
  AND status = 'published';
