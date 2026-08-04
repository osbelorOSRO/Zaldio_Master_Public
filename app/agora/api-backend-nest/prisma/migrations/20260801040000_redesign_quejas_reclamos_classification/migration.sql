-- Rediseño de quejas_reclamos, caso por caso en vivo con el usuario
-- (2026-08-01): la clasificación original era una única pregunta binaria
-- (quejas_pregunta_portabilidad) aplicada a TODO tipo de queja -- un cliente
-- con "mala señal" recibía instrucciones de cambio de chip sin sentido.
-- Ahora la clasificación inicial ("cuéntame tu queja") se resuelve contra un
-- vocabulario cerrado de 5 categorías (conversation.ComplaintCategory,
-- mismo mecanismo que objectionType/topicId), cada una con su propia
-- pregunta de confirmación -- ver internal/flows/temas_recurrentes.go's
-- QuejasReclamos doc comment para el árbol completo. Incluye un reintento
-- (quejas_clasificacion_reintento) antes del catch-all genérico, para
-- clientes monosilábicos o poco claros ("le damos una oportunidad y si no
-- puede ahí sí se deriva al 105", confirmado por el usuario).
--
-- Además, arreglo transversal a los 4 flows de temas_recurrentes.go
-- (chip_activacion/cambio_plan/quejas_reclamos/reimpresion_chip): todo
-- cierre ahora pasa por una despedida formal antes del terminal -- el mismo
-- bug que ya se había corregido en los 4 trámites comerciales
-- (postpago.go's "cancelado now informs the customer before closing",
-- 2026-07-29) nunca se propagó acá.
--
-- Verificado byte a byte contra `go run ./cmd/simplifica-artifacts` antes de
-- escribir esta migración.

-- Texto existente reformulado: ya no asume portación reciente como
-- primera pregunta universal, ahora es un follow-up dentro de la rama
-- logistica_entrega.
UPDATE simplifica_text_catalog
SET content = 'Cuéntame, ¿el chip nunca te ha llegado, o te llegó pero no sabes cómo activarlo?',
    updated_at = now()
WHERE text_id = 'quejas_pregunta_portabilidad'
  AND status = 'published';

INSERT INTO simplifica_text_catalog (text_id, version, content, status, created_at, updated_at)
VALUES
  ('queja_calidad_servicio_confirm', 1, 'Entiendo. ¿Hiciste una portabilidad a Movistar hace poco y este problema empezó justo cuando recibiste el chip nuevo, o ya eres cliente Movistar hace tiempo y es un problema de servicio en general?', 'published', now(), now()),
  ('queja_calidad_servicio_reciente', 1, 'Tranquilo, es normal que la línea tome algunas horas en registrarse completamente en la red después de una portabilidad. Si el problema continúa pasadas 24 horas, contáctanos nuevamente o llama al *105* para que lo revisen.', 'published', now(), now()),
  ('queja_canales_bloqueo_texto', 1, 'Puedes bloquear las llamadas de Movistar (números que comienzan con 600 u 809) directamente desde los ajustes de llamadas de tu teléfono, agregando esos números o prefijos a tu lista de bloqueados. Si prefieres, también puedes solicitar que dejen de contactarte llamando al *105*.', 'published', now(), now()),
  ('queja_canales_confirm', 1, 'Entiendo. ¿Es que quieres que dejen de llamarte (bloquear las llamadas de Movistar), o que un ejecutivo te llame porque no has logrado comunicarte por otros canales?', 'published', now(), now()),
  ('queja_canales_deriva_humano', 1, '¿Quieres que te derive a un chat con un ejecutivo humano?', 'published', now(), now()),
  ('queja_canales_llamada_texto', 1, 'Este canal de atención es de mensajería de texto y notas de voz — no realizamos llamadas salientes ni recibimos llamadas entrantes. Si prefieres atención telefónica, puedes contactar al *103* (Movistar móvil), *600 600 3000* (cualquier operador) o *105* (quejas y reclamos Movistar móvil).', 'published', now(), now()),
  ('queja_chip_confirm', 1, 'Entiendo que tienes un chip prepago Movistar y no has podido activarlo, ¿me confirmas para darte los pasos que debes seguir?', 'published', now(), now()),
  ('queja_chip_crossflow_puente', 1, 'Dale, sigamos con la activación de tu chip prepago.', 'published', now(), now()),
  ('queja_logistica_avanza_puente', 1, 'Perfecto, sigamos con tu portabilidad.', 'published', now(), now()),
  ('queja_logistica_confirm', 1, 'Para orientarte bien: ¿ya iniciaste una portabilidad y estás esperando que te llegue el chip, o es una consulta general antes de decidir, sobre cuánto se demoraría el proceso?', 'published', now(), now()),
  ('queja_logistica_consulta', 1, 'El tiempo puede variar según tu comuna y el proceso de portabilidad. ¿Quieres que avancemos con tu portabilidad para darte el detalle exacto?', 'published', now(), now()),
  ('queja_valor_facturado_cambio_plan_puente', 1, 'Perfecto, veamos tu cambio de plan.', 'published', now(), now()),
  ('queja_valor_facturado_confirm', 1, 'Entiendo. Para separar bien tu caso: ¿te está llegando un cobro distinto al que acordaste al contratar (por ejemplo, un valor más alto de lo pactado), o es que viste que el plan en oferta actual es más barato de lo que tú pagas y quieres cambiarte a uno más económico?', 'published', now(), now()),
  ('quejas_clasificacion_reintento', 1, 'No logré entender bien cuál es tu problema, ¿puedes contarme con un poco más de detalle qué está pasando?', 'published', now(), now())
ON CONFLICT (text_id, version) DO UPDATE SET
  content = EXCLUDED.content,
  status = 'published',
  updated_at = now();

-- quejas_reclamos: nodos cambiados y nuevos del árbol rediseñado.
UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  definition,
  '{nodes,quejas_activacion_pendiente}',
  '{"actions": [{"payload": {"textId": "quejas_activacion_pendiente"}, "type": "RENDER_TEXT"}, {"payload": {"textId": "cancelado_generico"}, "type": "RENDER_TEXT"}], "next": "quejas_cerrado", "type": "action"}'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'quejas_reclamos'
  AND status = 'published';

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  definition,
  '{nodes,quejas_cancelado}',
  '{"actions": [{"payload": {"textId": "cancelado_generico"}, "type": "RENDER_TEXT"}], "next": "quejas_cerrado", "type": "action"}'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'quejas_reclamos'
  AND status = 'published';

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  definition,
  '{nodes,quejas_clasificacion}',
  '{"acceptedEvents": ["TRAMITE_INTENT", "LATERAL_QUESTION", "FOCUS_ANSWER", "CANCELLATION", "EXPLICIT_HANDOFF_REQUEST"], "complaintCategoryRedirects": {"activacion_chip_prepago": "queja_chip_confirm", "calidad_servicio": "queja_calidad_servicio_confirm", "canales_atencion": "queja_canales_confirm", "logistica_entrega": "queja_logistica_confirm", "valor_facturado": "queja_valor_facturado_confirm"}, "promptTextId": "quejas_clasificacion", "transitions": {"CANCELLATION": "quejas_cancelado", "EXPLICIT_HANDOFF_REQUEST": "quejas_handoff_directo", "FOCUS_ANSWER": "quejas_clasificacion_reintento", "LATERAL_QUESTION": "quejas_clasificacion_reintento", "TRAMITE_INTENT": "quejas_clasificacion_reintento"}, "type": "question"}'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'quejas_reclamos'
  AND status = 'published';

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  definition,
  '{nodes,quejas_deriva_chip_portado}',
  '{"acceptedEvents": ["CONFIRMATION", "FOCUS_ANSWER", "CANCELLATION"], "promptTextId": "quejas_deriva_chip_portado", "transitions": {"CANCELLATION": "quejas_cancelado", "CONFIRMATION": "quejas_cancelado", "FOCUS_ANSWER": "quejas_handoff_chip_pendiente"}, "type": "question"}'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'quejas_reclamos'
  AND status = 'published';

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  definition,
  '{nodes,quejas_deriva_general}',
  '{"actions": [{"payload": {"textId": "quejas_deriva_general"}, "type": "RENDER_TEXT"}, {"payload": {"textId": "cancelado_generico"}, "type": "RENDER_TEXT"}], "next": "quejas_cerrado", "type": "action"}'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'quejas_reclamos'
  AND status = 'published';

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  definition,
  '{nodes,queja_calidad_servicio_confirm}',
  '{"acceptedEvents": ["CONFIRMATION", "REJECTION", "CANCELLATION"], "promptTextId": "queja_calidad_servicio_confirm", "transitions": {"CANCELLATION": "quejas_cancelado", "CONFIRMATION": "queja_calidad_servicio_reciente", "REJECTION": "quejas_deriva_general"}, "type": "question"}'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'quejas_reclamos'
  AND status = 'published';

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  definition,
  '{nodes,queja_calidad_servicio_reciente}',
  '{"actions": [{"payload": {"textId": "queja_calidad_servicio_reciente"}, "type": "RENDER_TEXT"}, {"payload": {"textId": "cancelado_generico"}, "type": "RENDER_TEXT"}], "next": "quejas_cerrado", "type": "action"}'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'quejas_reclamos'
  AND status = 'published';

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  definition,
  '{nodes,queja_canales_bloqueo_texto}',
  '{"actions": [{"payload": {"textId": "queja_canales_bloqueo_texto"}, "type": "RENDER_TEXT"}], "next": "queja_canales_deriva_humano", "type": "action"}'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'quejas_reclamos'
  AND status = 'published';

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  definition,
  '{nodes,queja_canales_confirm}',
  '{"acceptedEvents": ["CONFIRMATION", "REJECTION", "CANCELLATION"], "promptTextId": "queja_canales_confirm", "transitions": {"CANCELLATION": "quejas_cancelado", "CONFIRMATION": "queja_canales_bloqueo_texto", "REJECTION": "queja_canales_llamada_texto"}, "type": "question"}'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'quejas_reclamos'
  AND status = 'published';

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  definition,
  '{nodes,queja_canales_deriva_humano}',
  '{"acceptedEvents": ["CONFIRMATION", "REJECTION", "CANCELLATION"], "promptTextId": "queja_canales_deriva_humano", "transitions": {"CANCELLATION": "quejas_cancelado", "CONFIRMATION": "queja_canales_handoff", "REJECTION": "quejas_cancelado"}, "type": "question"}'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'quejas_reclamos'
  AND status = 'published';

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  definition,
  '{nodes,queja_canales_handoff}',
  '{"reason": "EXPLICIT_REQUEST", "type": "handoff"}'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'quejas_reclamos'
  AND status = 'published';

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  definition,
  '{nodes,queja_canales_llamada_texto}',
  '{"actions": [{"payload": {"textId": "queja_canales_llamada_texto"}, "type": "RENDER_TEXT"}], "next": "queja_canales_deriva_humano", "type": "action"}'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'quejas_reclamos'
  AND status = 'published';

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  definition,
  '{nodes,queja_chip_confirm}',
  '{"acceptedEvents": ["CONFIRMATION", "REJECTION", "CANCELLATION"], "promptTextId": "queja_chip_confirm", "transitions": {"CANCELLATION": "quejas_cancelado", "CONFIRMATION": "queja_chip_crossflow", "REJECTION": "queja_chip_handoff"}, "type": "question"}'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'quejas_reclamos'
  AND status = 'published';

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  definition,
  '{nodes,queja_chip_crossflow}',
  '{"actions": [{"payload": {"textId": "queja_chip_crossflow_puente"}, "type": "RENDER_TEXT"}], "next": "chip_paso1", "nextFlowId": "chip_activacion", "type": "action"}'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'quejas_reclamos'
  AND status = 'published';

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  definition,
  '{nodes,queja_chip_handoff}',
  '{"reason": "LOW_CONFIDENCE", "type": "handoff"}'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'quejas_reclamos'
  AND status = 'published';

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  definition,
  '{nodes,queja_logistica_avanza}',
  '{"actions": [{"payload": {"textId": "queja_logistica_avanza_puente"}, "type": "RENDER_TEXT"}], "next": "clasificacion", "nextFlowId": "portabilidad_postpago", "type": "action"}'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'quejas_reclamos'
  AND status = 'published';

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  definition,
  '{nodes,queja_logistica_confirm}',
  '{"acceptedEvents": ["CONFIRMATION", "REJECTION", "CANCELLATION"], "promptTextId": "queja_logistica_confirm", "transitions": {"CANCELLATION": "quejas_cancelado", "CONFIRMATION": "quejas_pregunta_portabilidad", "REJECTION": "queja_logistica_consulta"}, "type": "question"}'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'quejas_reclamos'
  AND status = 'published';

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  definition,
  '{nodes,queja_logistica_consulta}',
  '{"acceptedEvents": ["CONFIRMATION", "REJECTION", "CANCELLATION"], "promptTextId": "queja_logistica_consulta", "transitions": {"CANCELLATION": "quejas_cancelado", "CONFIRMATION": "queja_logistica_avanza", "REJECTION": "quejas_cancelado"}, "type": "question"}'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'quejas_reclamos'
  AND status = 'published';

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  definition,
  '{nodes,queja_valor_facturado_cambio_plan_crossflow}',
  '{"actions": [{"payload": {"textId": "queja_valor_facturado_cambio_plan_puente"}, "type": "RENDER_TEXT"}], "next": "cambioplan_deriva", "nextFlowId": "cambio_plan", "type": "action"}'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'quejas_reclamos'
  AND status = 'published';

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  definition,
  '{nodes,queja_valor_facturado_confirm}',
  '{"acceptedEvents": ["CONFIRMATION", "REJECTION", "CANCELLATION"], "promptTextId": "queja_valor_facturado_confirm", "transitions": {"CANCELLATION": "quejas_cancelado", "CONFIRMATION": "quejas_deriva_general", "REJECTION": "queja_valor_facturado_cambio_plan_crossflow"}, "type": "question"}'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'quejas_reclamos'
  AND status = 'published';

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  definition,
  '{nodes,quejas_clasificacion_reintento}',
  '{"acceptedEvents": ["TRAMITE_INTENT", "LATERAL_QUESTION", "FOCUS_ANSWER", "CANCELLATION", "EXPLICIT_HANDOFF_REQUEST"], "complaintCategoryRedirects": {"activacion_chip_prepago": "queja_chip_confirm", "calidad_servicio": "queja_calidad_servicio_confirm", "canales_atencion": "queja_canales_confirm", "logistica_entrega": "queja_logistica_confirm", "valor_facturado": "queja_valor_facturado_confirm"}, "promptTextId": "quejas_clasificacion_reintento", "transitions": {"CANCELLATION": "quejas_cancelado", "EXPLICIT_HANDOFF_REQUEST": "quejas_handoff_directo", "FOCUS_ANSWER": "quejas_deriva_general", "LATERAL_QUESTION": "quejas_deriva_general", "TRAMITE_INTENT": "quejas_deriva_general"}, "type": "question"}'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'quejas_reclamos'
  AND status = 'published';

-- chip_activacion: despedida formal antes de cerrar (nunca en silencio).
UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  definition,
  '{nodes,chip_terminal_cancelado}',
  '{"terminalStatus": "CANCELLED", "type": "terminal"}'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'chip_activacion'
  AND status = 'published';

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  definition,
  '{nodes,chip_cancelado}',
  '{"actions": [{"payload": {"textId": "cancelado_generico"}, "type": "RENDER_TEXT"}], "next": "chip_terminal_cancelado", "type": "action"}'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'chip_activacion'
  AND status = 'published';

-- cambio_plan: despedida formal antes de cerrar (nunca en silencio).
UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  definition,
  '{nodes,cambioplan_terminal_cancelado}',
  '{"terminalStatus": "CANCELLED", "type": "terminal"}'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'cambio_plan'
  AND status = 'published';

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  definition,
  '{nodes,cambioplan_cancelado}',
  '{"actions": [{"payload": {"textId": "cancelado_generico"}, "type": "RENDER_TEXT"}], "next": "cambioplan_terminal_cancelado", "type": "action"}'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'cambio_plan'
  AND status = 'published';

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  definition,
  '{nodes,cambioplan_deriva}',
  '{"actions": [{"payload": {"textId": "cambioplan_deriva"}, "type": "RENDER_TEXT"}, {"payload": {"textId": "cancelado_generico"}, "type": "RENDER_TEXT"}], "next": "cambioplan_cerrado", "type": "action"}'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'cambio_plan'
  AND status = 'published';

-- reimpresion_chip: despedida formal antes de cerrar (nunca en silencio).
UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  definition,
  '{nodes,reimpresion_terminal_cancelado}',
  '{"terminalStatus": "CANCELLED", "type": "terminal"}'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'reimpresion_chip'
  AND status = 'published';

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  definition,
  '{nodes,reimpresion_cancelado}',
  '{"actions": [{"payload": {"textId": "cancelado_generico"}, "type": "RENDER_TEXT"}], "next": "reimpresion_terminal_cancelado", "type": "action"}'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'reimpresion_chip'
  AND status = 'published';

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  definition,
  '{nodes,reimpresion_deriva}',
  '{"actions": [{"payload": {"textId": "reimpresion_deriva"}, "type": "RENDER_TEXT"}, {"payload": {"textId": "cancelado_generico"}, "type": "RENDER_TEXT"}], "next": "reimpresion_cerrado", "type": "action"}'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'reimpresion_chip'
  AND status = 'published';
