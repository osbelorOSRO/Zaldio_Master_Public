-- Corrección en vivo 2026-07-31 (feedback directo del usuario, tras la
-- migración anterior 20260731050000): el contador de "2ª ambigüedad
-- seguida" (N-P04) no debe ser un campo por nodo — debe aplicar
-- genéricamente a cualquier nodo de cualquier trámite/flujo, enganchado en
-- el fallback ya existente del motor (winner==nil, "nada de lo que dijo el
-- cliente coincidió con ninguna regla existente de este nodo"). La
-- definición precisa, aclarada por el usuario: ambigüedad NUNCA es "el
-- trámite todavía no se sabe" — un nodo con sus propias reglas explícitas
-- (como el árbol de clasificación) nunca cae en este fallback, aunque el
-- trámite en sí siga sin resolverse.
--
-- Esta migración:
--   1. Revierte el campo por-nodo `ambiguityEscalateNode` en
--      oferta_default_close (sin_clasificar) — ya no aplica ahí.
--   2. Saca la transición explícita AMBIGUOUS_INPUT de oferta_default_close
--      (queda solo en acceptedEvents, para que el LLM tenga una forma
--      legítima de decir "ninguna de las anteriores" — sin una regla, cae
--      en el fallback genérico del motor).
--   3. Agrega `ambiguityEscalateNode` a NIVEL DE FLUJO (no de nodo) en los
--      5 flujos: sin_clasificar y los 4 trámites reales.

UPDATE simplifica_flow_catalog
SET definition = (definition #- '{nodes,oferta_default_close,ambiguityEscalateNode}')
                  #- '{nodes,oferta_default_close,transitions,AMBIGUOUS_INPUT}',
    updated_at = now()
WHERE flow_id = 'sin_clasificar'
  AND status = 'published';

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(definition, '{ambiguityEscalateNode}', '"handoff_oferta_ambigua"'::jsonb, true),
    updated_at = now()
WHERE flow_id = 'sin_clasificar'
  AND status = 'published';

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(definition, '{ambiguityEscalateNode}', '"handoff_objecion"'::jsonb, true),
    updated_at = now()
WHERE flow_id = 'portabilidad_postpago'
  AND status = 'published';

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(definition, '{ambiguityEscalateNode}', '"ln_handoff_objecion"'::jsonb, true),
    updated_at = now()
WHERE flow_id = 'linea_nueva'
  AND status = 'published';

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(definition, '{ambiguityEscalateNode}', '"pp_handoff_objecion"'::jsonb, true),
    updated_at = now()
WHERE flow_id = 'portabilidad_prepago'
  AND status = 'published';

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(definition, '{ambiguityEscalateNode}', '"salto_handoff_objecion"'::jsonb, true),
    updated_at = now()
WHERE flow_id = 'salto_prepago'
  AND status = 'published';
