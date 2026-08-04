-- Update portabilidad_postpago flow to the latest version (2026-07-25):
-- - persist_rut -> request_check1 (RUT check before phone capture)
-- - wait_check1.EVALUATION_COMPLETED -> captura_telefonos
-- - no_elegible action node -> terminal_no_elegible
-- - ask_linea_nueva question node + fallback_linea_nueva_crossflow
-- - present_offer PRESENT_OFFER + RENDER_TEXT, wait_check2 timeout 600s
-- - persist_telefono -> request_check2 (multi-line)
-- - CONFIRMATION/REJECTION events added to clasificacion nodes

DELETE FROM simplifica_flow_catalog WHERE flow_id = 'portabilidad_postpago' AND status = 'published';

INSERT INTO simplifica_flow_catalog (flow_id, status, definition, version, created_at, updated_at)
VALUES (
    'portabilidad_postpago',
    'published',
    '{
  "flowId": "portabilidad_postpago",
  "version": 1,
  "startNode": "clasificacion",
  "nodes": {
    "clasificacion": {
      "type": "question",
      "promptTextId": "postpago_clasificacion",
      "acceptedEvents": ["TRAMITE_INTENT", "CANCELLATION", "EXPLICIT_HANDOFF_REQUEST", "LATERAL_QUESTION"],
      "equipoMencionNode": "equipo_mencion",
      "transitions": {
        "TRAMITE_INTENT": "captura_lineas",
        "CANCELLATION": "cancelado",
        "EXPLICIT_HANDOFF_REQUEST": "handoff_directo",
        "LATERAL_QUESTION": "clasificacion"
      }
    },
    "captura_lineas": {
      "type": "question",
      "promptTextId": "postpago_captura_lineas",
      "acceptedEvents": ["FOCUS_ANSWER", "CANCELLATION", "LATERAL_QUESTION"],
      "equipoMencionNode": "equipo_mencion",
      "transitions": {
        "FOCUS_ANSWER": "persist_lineas",
        "CANCELLATION": "cancelado",
        "LATERAL_QUESTION": "captura_lineas"
      }
    },
    "persist_lineas": {
      "type": "action",
      "actions": [{"type": "PERSIST_SLOT", "payload": {"slotType": "cantidad_lineas"}}],
      "next": "captura_rut"
    },
    "captura_rut": {
      "type": "question",
      "promptTextId": "postpago_captura_rut",
      "acceptedEvents": ["SLOT_CANDIDATE", "CORRECTION", "CANCELLATION", "LATERAL_QUESTION"],
      "equipoMencionNode": "equipo_mencion",
      "transitions": {
        "SLOT_CANDIDATE": "persist_rut",
        "CORRECTION": "captura_rut",
        "CANCELLATION": "cancelado",
        "LATERAL_QUESTION": "captura_rut"
      }
    },
    "persist_rut": {
      "type": "action",
      "actions": [{"type": "PERSIST_SLOT", "payload": {"slotType": "rut"}}],
      "next": "request_check1"
    },
    "request_check1": {
      "type": "action",
      "actions": [{"type": "REQUEST_EVALUATION", "payload": {"checkType": "rut", "stageActual": "check_1_rut"}}],
      "next": "wait_check1"
    },
    "wait_check1": {
      "type": "wait_external",
      "awaitsEvents": ["EVALUATION_COMPLETED", "EVALUATION_FAILED", "EVALUATION_TIMED_OUT"],
      "timeoutSeconds": 300,
      "onTimeout": "handoff_tecnico",
      "transitions": {
        "EVALUATION_COMPLETED": "captura_telefonos",
        "EVALUATION_FAILED": "no_elegible",
        "EVALUATION_TIMED_OUT": "handoff_tecnico"
      }
    },
    "captura_telefonos": {
      "type": "question",
      "promptTextId": "postpago_captura_telefonos",
      "acceptedEvents": ["SLOT_CANDIDATE", "CORRECTION", "CANCELLATION", "LATERAL_QUESTION"],
      "equipoMencionNode": "equipo_mencion",
      "transitions": {
        "SLOT_CANDIDATE": "persist_telefono",
        "CORRECTION": "captura_telefonos",
        "CANCELLATION": "cancelado",
        "LATERAL_QUESTION": "captura_telefonos"
      }
    },
    "persist_telefono": {
      "type": "action",
      "actions": [{"type": "PERSIST_SLOT", "payload": {"slotType": "telefono"}}],
      "next": "request_check2"
    },
    "request_check2": {
      "type": "action",
      "actions": [{"type": "REQUEST_EVALUATION", "payload": {"checkType": "lineas", "stageActual": "check_2_lineas"}}],
      "next": "wait_check2"
    },
    "wait_check2": {
      "type": "wait_external",
      "awaitsEvents": ["EVALUATION_COMPLETED", "EVALUATION_FAILED", "EVALUATION_TIMED_OUT"],
      "timeoutSeconds": 600,
      "onTimeout": "handoff_tecnico",
      "transitions": {
        "EVALUATION_COMPLETED": "present_offer",
        "EVALUATION_FAILED": "fallback_linea_nueva",
        "EVALUATION_TIMED_OUT": "handoff_tecnico"
      }
    },
    "present_offer": {
      "type": "action",
      "actions": [{"type": "PRESENT_OFFER", "payload": {"kind": "portabilidad"}}, {"type": "RENDER_TEXT", "payload": {"textId": "postpago_eligible"}}],
      "offerKind": "portabilidad",
      "presentsOfferFromCandidate": true,
      "next": "offer_close"
    },
    "offer_close": {
      "type": "question",
      "promptTextId": "postpago_cierre_oferta",
      "offerKind": "portabilidad",
      "negotiatesOffer": true,
      "acceptedEvents": ["CONFIRMATION", "REJECTION", "CANCELLATION", "LATERAL_QUESTION"],
      "equipoMencionNode": "equipo_mencion",
      "transitions": {
        "CONFIRMATION": "acepta_oferta",
        "REJECTION": "resolve_objection",
        "CANCELLATION": "cancelado",
        "LATERAL_QUESTION": "offer_close"
      }
    },
    "resolve_objection": {
      "type": "action",
      "resolvesObjection": true,
      "offerKind": "portabilidad",
      "escalateNode": "handoff_objecion",
      "next": "offer_close"
    },
    "acepta_oferta": {
      "type": "action",
      "actions": [{"type": "RENDER_TEXT", "payload": {"textId": "postpago_oferta_aceptada"}}],
      "next": "handoff_venta"
    },
    "no_elegible": {
      "type": "action",
      "actions": [{"type": "RENDER_TEXT", "payload": {"textId": "postpago_no_elegible"}}],
      "next": "terminal_no_elegible"
    },
    "terminal_no_elegible": {
      "type": "terminal",
      "terminalStatus": "NOT_ELIGIBLE"
    },
    "fallback_linea_nueva": {
      "type": "action",
      "actions": [{"type": "RENDER_TEXT", "payload": {"textId": "postpago_fallback_linea_nueva"}}],
      "next": "ask_linea_nueva"
    },
    "ask_linea_nueva": {
      "type": "question",
      "promptTextId": "postpago_fallback_linea_nueva",
      "acceptedEvents": ["CONFIRMATION", "REJECTION", "CANCELLATION"],
      "transitions": {
        "CONFIRMATION": "fallback_linea_nueva_crossflow",
        "REJECTION": "notify_cancelado",
        "CANCELLATION": "cancelado"
      }
    },
    "fallback_linea_nueva_crossflow": {
      "type": "action",
      "actions": [{"type": "RENDER_TEXT", "payload": {"textId": "postpago_fallback_linea_nueva"}}],
      "next": "ln_clasificacion",
      "nextFlowId": "linea_nueva"
    },
    "cancelado": {
      "type": "action",
      "actions": [{"type": "RENDER_TEXT", "payload": {"textId": "postpago_cancelado"}}],
      "next": "terminal_cancelado"
    },
    "terminal_cancelado": {
      "type": "terminal",
      "terminalStatus": "CANCELLED"
    },
    "notify_cancelado": {
      "type": "action",
      "actions": [{"type": "RENDER_TEXT", "payload": {"textId": "postpago_cancelado"}}],
      "next": "terminal_cancelado"
    },
    "handoff_venta": {
      "type": "handoff",
      "reason": "FLOW_RULE"
    },
    "handoff_directo": {
      "type": "handoff",
      "reason": "EXPLICIT_REQUEST"
    },
    "handoff_tecnico": {
      "type": "handoff",
      "reason": "TECHNICAL_FAILURE"
    },
    "handoff_objecion": {
      "type": "handoff",
      "reason": "LOW_CONFIDENCE"
    },
    "equipo_mencion": {
      "type": "action",
      "actions": [{"type": "RENDER_TEXT", "payload": {"textId": "equipo_mencion_texto"}}],
      "next": "equipo_mencion_confirm"
    },
    "equipo_mencion_confirm": {
      "type": "question",
      "promptTextId": "postpago_equipo_mencion_confirm",
      "acceptedEvents": ["CONFIRMATION", "REJECTION"],
      "preservesPendingFocus": true,
      "resumesPendingFocus": true,
      "transitions": {
        "CONFIRMATION": "equipo_mencion_confirm",
        "REJECTION": "cancelado"
      }
    }
  }
}'::jsonb,
    1,
    now(),
    now()
)
ON CONFLICT (flow_id, version) DO UPDATE SET
    definition = EXCLUDED.definition,
    status = 'published',
    updated_at = now();
