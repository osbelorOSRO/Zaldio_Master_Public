-- Corrige regresión del sync de artefactos SIMPLIFICA v1 (2026-08-01):
-- postpago_fallback_prepago volvió a incluir una pregunta y, al auto-continuar
-- hacia pp_captura_lineas, el cliente recibía dos preguntas seguidas.
-- Este text_id debe ser solo una confirmación; prepago_captura_lineas es la
-- única pregunta de ese salto.

UPDATE simplifica_text_catalog
SET
  content = 'Entendido. Vamos con portabilidad prepago entonces.',
  updated_at = now()
WHERE text_id = 'postpago_fallback_prepago'
  AND version = 1;
