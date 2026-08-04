-- Bootstrap router used by every new SIMPLIFICA thread. The backend owns
-- the welcome text; this artifact only routes classified intents and renders
-- the already catalogued initial classification question when ambiguous.
INSERT INTO simplifica_flow_catalog (flow_id, version, definition, status)
VALUES (
  'sin_clasificar', 1,
  '{"flowId":"sin_clasificar","version":1,"startNode":"inicio","nodes":{"inicio":{"type":"question","acceptedEvents":["TRAMITE_INTENT","LATERAL_QUESTION","AMBIGUOUS_INPUT","OUT_OF_SCOPE_QUESTION","EXPLICIT_HANDOFF_REQUEST","CANCELLATION"],"transitions":{"TRAMITE_INTENT":"pedir_clasificacion","LATERAL_QUESTION":"pedir_clasificacion","AMBIGUOUS_INPUT":"pedir_clasificacion","OUT_OF_SCOPE_QUESTION":"pedir_clasificacion","EXPLICIT_HANDOFF_REQUEST":"handoff_directo","CANCELLATION":"cancelado"}},"pedir_clasificacion":{"type":"action","actions":[{"type":"RENDER_TEXT","payload":{"textId":"postpago_clasificacion"}}],"next":"inicio"},"handoff_directo":{"type":"handoff","reason":"EXPLICIT_REQUEST"},"cancelado":{"type":"terminal","terminalStatus":"CANCELLED"}}}'::jsonb,
  'published'
)
ON CONFLICT (flow_id, version) DO UPDATE
SET definition = EXCLUDED.definition, status = 'published', updated_at = now();
