-- Bug found live 2026-08-01, el día después del deploy anterior
-- (20260731040000_add_rut_first_message_capture): un cliente cuyo primer
-- mensaje fue solo "15197301-9" quedó atrapado respondiendo "No" a la
-- misma pregunta de clasificación una y otra vez, sin avanzar nunca.
--
-- Causa real: el LLM no es 100% determinista clasificando un RUT suelto —
-- a veces produce TRAMITE_INTENT con el flowId default (caso que el fix
-- anterior sí cubre, vía el atajo de pipeline.go), pero esta vez produjo
-- AMBIGUOUS_INPUT. El extractor determinista igual capturó el RUT (gana
-- por precedencia sobre cualquier acto del LLM) y aterrizó en el propio
-- "persist_rut_temprano" de sin_clasificar — pero ese nodo apuntaba a
-- pedir_clasificacion -> inicio, un loop mudo: "inicio" nunca interpreta
-- un "Sí"/"No" suelto por sí misma (es solo la puerta de entrada), así que
-- cada respuesta del cliente reabría la misma pregunta para siempre.
--
-- Fix: persist_rut_temprano ahora cruza directo a la propia
-- "clasificacion" de portabilidad_postpago (mismo destino que ya usa el
-- atajo de pipeline.go para el caso RUT+TRAMITE_INTENT combinados) — un
-- RUT suelto SIEMPRE llega ahí, sin importar qué haya clasificado el LLM
-- esa misma vuelta. clasificacion ya tiene su propio manejo de
-- CONFIRMATION/REJECTION funcionando, nunca se duplica.
--
-- Verificado byte a byte contra `go run ./cmd/simplifica-artifacts` antes
-- de escribir esta migración: este es el único diff real (aparte del nodo
-- "cancelado" huérfano y preexistente, ya detectado en una migración
-- anterior, sin relación con este fix).

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
      jsonb_set(definition, '{nodes,persist_rut_temprano,next}', '"clasificacion"'::jsonb, false),
      '{nodes,persist_rut_temprano,nextFlowId}', '"portabilidad_postpago"'::jsonb, true
    ),
    updated_at = now()
WHERE flow_id = 'sin_clasificar'
  AND status = 'published';
