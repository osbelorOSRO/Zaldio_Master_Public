-- Fuente única de trazabilidad por lead/thread: canal normalizado + anuncio (tiene/cuál) + llaves de venta y agente.
-- Todas las superficies (Leads, Dashboard, Reportes) consumen esta vista para ser congruentes entre sí.
-- Ver docs-internal/activos/PLAN_TRAZABILIDAD_CANAL_ANUNCIO.md
CREATE OR REPLACE VIEW lead_trazabilidad AS
SELECT
  t.session_id,
  -- Canal (siempre presente): provider (prefijo de session_id) + object_type.
  -- threads no tiene columna provider; se deriva del prefijo PROVIDER:OBJECTTYPE:... del session_id.
  CASE
    WHEN split_part(t.session_id, ':', 1) = 'BAILEYS' THEN 'WHATSAPP'
    WHEN split_part(t.session_id, ':', 1) = 'FCA'     THEN 'MARKETPLACE'
    WHEN t.object_type = 'INSTAGRAM'                   THEN 'INSTAGRAM'
    ELSE 'FANPAGE'
  END AS canal,
  -- Anuncio (nullable): el de origen (first_seen_at más antiguo) de la tabla del canal correspondiente.
  -- wa_ad_leads y fca_marketplace_leads son 1:N por session_id; meta_fanpage_ad_leads es 1:1.
  COALESCE(wa.source_id, fp.ad_id, mk.source_id)                AS anuncio_id,
  COALESCE(wa.title, fp.ad_name, mk.title)                      AS anuncio_titulo,
  (COALESCE(wa.source_id, fp.ad_id, mk.source_id) IS NOT NULL)  AS tiene_anuncio,
  -- Venta + agente vendedor (llaves; el detalle se une donde se necesite). Última venta no borrada.
  sr.venta_id,
  sr.vendedor_user_id
FROM threads t
LEFT JOIN LATERAL (
  SELECT source_id, title FROM wa_ad_leads w
  WHERE w.session_id = t.session_id
  ORDER BY first_seen_at ASC NULLS LAST
  LIMIT 1
) wa ON true
LEFT JOIN meta_fanpage_ad_leads fp ON fp.session_id = t.session_id
LEFT JOIN LATERAL (
  SELECT source_id, title FROM fca_marketplace_leads m
  WHERE m.session_id = t.session_id
  ORDER BY first_seen_at ASC NULLS LAST
  LIMIT 1
) mk ON true
LEFT JOIN LATERAL (
  SELECT id AS venta_id, seller_user_id AS vendedor_user_id FROM sales_record s
  WHERE s.session_id = t.session_id AND s.deleted_at IS NULL
  ORDER BY created_at DESC
  LIMIT 1
) sr ON true;
