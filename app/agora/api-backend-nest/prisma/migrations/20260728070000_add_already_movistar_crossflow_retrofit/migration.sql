-- Retrofit de entrada cruzada para dos motivos puntuales del Check 2 de
-- portabilidad (postpago y prepago), aclarado por el usuario 2026-07-28:
-- "el número ya es Movistar" (código donante "0" + factibilidad "ACTIVE")
-- ya no cae en el fallback genérico de línea nueva — salta a cambio_plan
-- (sección 12.7.3). "portabilidad ya en curso, pendiente de chip" (código
-- propio del donante + factibilidad "PENDING PORT IN") salta al sub-caso ya
-- existente de quejas_reclamos (sección 12.7.4). precheck-service
-- (resolve_already_movistar_reason, servidor_fastapi.py) ya distingue
-- estos dos casos con sus propios reasonCode
-- (ALREADY_MOVISTAR_ACTIVE_PLAN / ALREADY_MOVISTAR_PENDING_PORT).
--
-- Contraparte de simplifica-service's internal/flows/postpago.go y
-- internal/flows/portabilidad_prepago.go (mismo cambio, mismos nodos) — ver
-- esos archivos para el detalle. Verificado en vivo contra precheck-service
-- real antes de escribir esta migración (RUT 15197301-9/979555395 para
-- ACTIVE, RUT 28384004-2/929996350 para PENDING PORT).

-- === portabilidad_postpago: ReasonCodeRedirects en wait_check2 ===

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  definition,
  '{nodes,wait_check2,reasonCodeRedirects}',
  '{
    "ALREADY_MOVISTAR_ACTIVE_PLAN": "already_movistar_active_crossflow",
    "ALREADY_MOVISTAR_PENDING_PORT": "already_movistar_pending_crossflow"
  }'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'portabilidad_postpago'
  AND status = 'published';

-- === portabilidad_postpago: nuevos nodos crossflow ===

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  definition,
  '{nodes,already_movistar_active_crossflow}',
  '{
    "type": "action",
    "actions": [
      {"type": "RENDER_TEXT", "payload": {"textId": "ya_es_movistar_activo_generico"}}
    ],
    "next": "cambioplan_deriva",
    "nextFlowId": "cambio_plan"
  }'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'portabilidad_postpago'
  AND status = 'published';

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  definition,
  '{nodes,already_movistar_pending_crossflow}',
  '{
    "type": "action",
    "actions": [
      {"type": "RENDER_TEXT", "payload": {"textId": "ya_es_movistar_pendiente_generico"}}
    ],
    "next": "quejas_deriva_chip_portado",
    "nextFlowId": "quejas_reclamos"
  }'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'portabilidad_postpago'
  AND status = 'published';

-- === portabilidad_prepago: ReasonCodeRedirects en pp_wait_check2 ===

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  definition,
  '{nodes,pp_wait_check2,reasonCodeRedirects}',
  '{
    "ALREADY_MOVISTAR_ACTIVE_PLAN": "pp_already_movistar_active_crossflow",
    "ALREADY_MOVISTAR_PENDING_PORT": "pp_already_movistar_pending_crossflow"
  }'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'portabilidad_prepago'
  AND status = 'published';

-- === portabilidad_prepago: nuevos nodos crossflow ===

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  definition,
  '{nodes,pp_already_movistar_active_crossflow}',
  '{
    "type": "action",
    "actions": [
      {"type": "RENDER_TEXT", "payload": {"textId": "ya_es_movistar_activo_generico"}}
    ],
    "next": "cambioplan_deriva",
    "nextFlowId": "cambio_plan"
  }'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'portabilidad_prepago'
  AND status = 'published';

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
  definition,
  '{nodes,pp_already_movistar_pending_crossflow}',
  '{
    "type": "action",
    "actions": [
      {"type": "RENDER_TEXT", "payload": {"textId": "ya_es_movistar_pendiente_generico"}}
    ],
    "next": "quejas_deriva_chip_portado",
    "nextFlowId": "quejas_reclamos"
  }'::jsonb,
  true
),
updated_at = now()
WHERE flow_id = 'portabilidad_prepago'
  AND status = 'published';

-- === Catálogo de textos: respaldo estático compartido entre los dos flujos
--     (en la práctica siempre reemplazado por el clientMessage dinámico que
--     manda precheck-service) ===

INSERT INTO simplifica_text_catalog (text_id, version, content, status, created_at, updated_at)
VALUES
  ('ya_es_movistar_activo_generico', 1, 'El número que quieres portar ya tiene un plan activo de Movistar.', 'published', now(), now()),
  ('ya_es_movistar_pendiente_generico', 1, 'El número que quieres portar ya tiene una portabilidad a Movistar en curso.', 'published', now(), now())
ON CONFLICT (text_id, version) DO UPDATE SET
  content = EXCLUDED.content,
  status = 'published',
  updated_at = now();
