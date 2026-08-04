-- Dos bugs encontrados en vivo, 2026-07-30/31, ambos causaban silencio total
-- (o peor, datos mal persistidos) sin ningún cambio de estructura de flujo —
-- la lógica nueva vive en el motor de decisión (genérica, aplica a
-- cualquier nodo) y en el pipeline, no en simplifica_flow_catalog. Esta
-- migración solo agrega los 2 textos nuevos que esa lógica usa.
--
-- 1. El motor ahora compara el tipo real de un SLOT_CANDIDATE (rut vs
--    telefono) contra lo que el nodo destino espera antes de aceptarlo —
--    antes persistía ciegamente el valor bajo la etiqueta esperada, sin
--    validar que el cliente hubiera mandado el dato correcto (ej. reenviar
--    el RUT donde se pedía el teléfono se guardaba como si fuera el
--    teléfono, sin ningún aviso).
-- 2. El pipeline ya no invoca al intérprete cuando el nodo actual es
--    wait_external (espera un callback real) — antes forzaba al LLM a
--    clasificar cualquier mensaje de chat como EVALUATION_COMPLETED/
--    FAILED/TIMED_OUT, alucinando eventos falsos que terminaban
--    descartados en silencio.

INSERT INTO simplifica_text_catalog (text_id, version, content, status, created_at, updated_at)
VALUES
  ('slot_tipo_incorrecto_generico', 1, 'Ese dato no corresponde a lo que te pedí. ¿Podrías confirmarlo o volver a enviarlo?', 'published', now(), now()),
  ('esperando_evaluacion_generico', 1, 'Seguimos procesando tu solicitud, en un momento te contamos el resultado.', 'published', now(), now())
ON CONFLICT (text_id, version) DO UPDATE SET
  content = EXCLUDED.content,
  status = 'published',
  updated_at = now();
