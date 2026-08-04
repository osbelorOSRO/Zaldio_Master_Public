-- Feedback en vivo del usuario, 2026-07-31: "porque dejaste la validacion
-- del rut en el llm pudiendo hacer un script deterministico para eso". Los
-- 7 nodos *_captura_rut/*_captura_telefonos (4 trámites comerciales) ya no
-- ofrecen SLOT_CANDIDATE al LLM en absoluto -- rut/telefono siempre vienen
-- del extractor determinístico (checksum-validado), que sigue funcionando
-- igual porque no depende de este campo (solo restringe el vocabulario del
-- intérprete, `transitions` sigue intacto). Un candidato con la forma
-- correcta pero checksum inválido ahora se detecta 100% determinísticamente
-- en el pipeline, sin pasar por el LLM.
--
-- Textos: reemplaza el genérico compartido por dos textos específicos por
-- tipo (feedback en vivo: "no quiero algo generico, prefiero algo mas
-- especifico para cada tipo de slot").

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  jsonb_set(
    definition,
    '{nodes,captura_rut,acceptedEvents}',
    '["CORRECTION", "CANCELLATION", "LATERAL_QUESTION", "EXPLICIT_HANDOFF_REQUEST"]'::jsonb,
    true
  ),
  '{nodes,captura_telefonos,acceptedEvents}',
  '["CORRECTION", "CANCELLATION", "LATERAL_QUESTION", "EXPLICIT_HANDOFF_REQUEST"]'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'portabilidad_postpago'
  AND status = 'published';

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  definition,
  '{nodes,ln_captura_rut,acceptedEvents}',
  '["CORRECTION", "CANCELLATION", "LATERAL_QUESTION", "EXPLICIT_HANDOFF_REQUEST"]'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'linea_nueva'
  AND status = 'published';

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  jsonb_set(
    definition,
    '{nodes,pp_captura_rut,acceptedEvents}',
    '["CORRECTION", "CANCELLATION", "LATERAL_QUESTION", "EXPLICIT_HANDOFF_REQUEST"]'::jsonb,
    true
  ),
  '{nodes,pp_captura_telefonos,acceptedEvents}',
  '["CORRECTION", "CANCELLATION", "LATERAL_QUESTION", "EXPLICIT_HANDOFF_REQUEST"]'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'portabilidad_prepago'
  AND status = 'published';

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  jsonb_set(
    definition,
    '{nodes,salto_captura_rut,acceptedEvents}',
    '["CORRECTION", "CANCELLATION", "LATERAL_QUESTION", "EXPLICIT_HANDOFF_REQUEST"]'::jsonb,
    true
  ),
  '{nodes,salto_captura_numero,acceptedEvents}',
  '["CORRECTION", "REJECTION", "CANCELLATION", "LATERAL_QUESTION", "EXPLICIT_HANDOFF_REQUEST"]'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'salto_prepago'
  AND status = 'published';

INSERT INTO simplifica_text_catalog (text_id, version, content, status, created_at, updated_at)
VALUES
  ('rut_invalido_generico', 1, 'Lo siento, este RUT no es válido, ¿podrías verificar y volver a escribirlo?', 'published', now(), now()),
  ('telefono_invalido_generico', 1, 'Lo siento, este no parece ser un número telefónico válido, ¿podrías escribirlo en el formato correcto? Ejemplo +56911111111', 'published', now(), now())
ON CONFLICT (text_id, version) DO UPDATE SET
  content = EXCLUDED.content,
  status = 'published',
  updated_at = now();
