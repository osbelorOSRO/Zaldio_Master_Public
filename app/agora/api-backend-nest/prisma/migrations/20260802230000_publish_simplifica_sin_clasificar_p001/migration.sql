-- Publica el flujo sin_clasificar actualizado de SIMPLIFICA.
-- Fuente: simplifica-service `go run ./cmd/simplifica-artifacts`, tras
-- cambiar el plan gancho default de presenta_oferta_default de P030 (retirado
-- del catalogo, activo=false) a P001, y su offerKind de "portabilidad" a
-- "alta" (P001 aplica a alta/salto, no a portabilidad -- el filtro de
-- candidatos del backend exige aplica_post_a_post=true para kind=portabilidad).
-- Validado en local junto al orquestador antes de publicar.

INSERT INTO simplifica_flow_catalog
  (flow_id, version, definition, status, created_at, updated_at)
VALUES
  ('sin_clasificar', 1, '{"ambiguityEscalateNode":"handoff_oferta_ambigua","flowId":"sin_clasificar","nodes":{"acepta_oferta_default_avanza":{"next":"clasificacion","nextFlowId":"portabilidad_postpago","type":"action"},"cancelado_oferta_default":{"actions":[{"payload":{"textId":"cancelado_generico"},"type":"RENDER_TEXT"}],"next":"terminal_cancelado_oferta_default","type":"action"},"handoff_directo":{"reason":"EXPLICIT_REQUEST","type":"handoff"},"handoff_oferta_ambigua":{"reason":"LOW_CONFIDENCE","type":"handoff"},"handoff_oferta_objecion":{"reason":"LOW_CONFIDENCE","type":"handoff"},"inicio":{"acceptedEvents":["TRAMITE_INTENT","LATERAL_QUESTION","AMBIGUOUS_INPUT","OUT_OF_SCOPE_QUESTION","EXPLICIT_HANDOFF_REQUEST","CANCELLATION"],"offerInquiryNode":"presenta_oferta_default","transitions":{"AMBIGUOUS_INPUT":"pedir_clasificacion","CANCELLATION":"pedir_clasificacion","EXPLICIT_HANDOFF_REQUEST":"handoff_directo","LATERAL_QUESTION":"pedir_clasificacion","OUT_OF_SCOPE_QUESTION":"pedir_clasificacion","SLOT_CANDIDATE":"persist_rut_temprano","TRAMITE_INTENT":"pedir_clasificacion"},"type":"question"},"oferta_default_close":{"acceptedEvents":["CONFIRMATION","REJECTION","CANCELLATION","LATERAL_QUESTION","AMBIGUOUS_INPUT","EXPLICIT_HANDOFF_REQUEST"],"negotiatesOffer":true,"offerKind":"alta","promptTextId":"oferta_default_cierre","transitions":{"CANCELLATION":"cancelado_oferta_default","CONFIRMATION":"acepta_oferta_default_avanza","EXPLICIT_HANDOFF_REQUEST":"handoff_directo","LATERAL_QUESTION":"resolve_oferta_objection","REJECTION":"resolve_oferta_objection"},"type":"question"},"pedir_clasificacion":{"actions":[{"payload":{"textId":"postpago_clasificacion"},"type":"RENDER_TEXT"}],"next":"inicio","type":"action"},"persist_rut_temprano":{"actions":[{"payload":{"slotType":"rut"},"type":"PERSIST_SLOT"}],"next":"clasificacion","nextFlowId":"portabilidad_postpago","type":"action"},"presenta_oferta_default":{"actions":[{"payload":{"kind":"alta"},"type":"PRESENT_OFFER"}],"next":"oferta_default_close","offerKind":"alta","presentsFixedOfferCode":"P001","type":"action"},"resolve_oferta_objection":{"escalateNode":"handoff_oferta_objecion","next":"oferta_default_close","offerKind":"alta","resolvesObjection":true,"type":"action"},"terminal_cancelado_oferta_default":{"terminalStatus":"CANCELLED","type":"terminal"}},"startNode":"inicio","version":1}'::jsonb, 'published', now(), now())
ON CONFLICT (flow_id, version) DO UPDATE SET
  definition = EXCLUDED.definition,
  status = 'published',
  updated_at = now();
