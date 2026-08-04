-- Actualizacion de precios_planes segun catalogo nuevo (agosto 2026).
-- Fuente: precios-planes_nuevos.csv, validado en local antes de publicar.
-- Solo toca: precio_base, precio_normal, aplica_alta, aplica_salta,
-- aplica_post_a_post, aplica_pre_a_post, precio_unico. nombre/tipo/
-- descripcion/lineas/url_archivo/duracion_precio/gigas/minutos/roaming/
-- tiene_redes_libres quedan intactos.
--
-- Los codigos que no estan en el catalogo nuevo se desactivan
-- (soft-delete via activo=false), nunca se borran: thread_offer_events.
-- codigo no tiene FK a esta tabla y quedaria huerfano.

-- 1) Los 20 codigos que siguen existiendo, con precio/modalidad nuevos.
UPDATE precios_planes AS pp SET
  precio_base = v.precio_base,
  precio_normal = v.precio_normal,
  aplica_alta = v.aplica_alta,
  aplica_salta = v.aplica_salta,
  aplica_post_a_post = v.aplica_post_a_post,
  aplica_pre_a_post = v.aplica_pre_a_post,
  precio_unico = v.precio_unico
FROM (VALUES
  ('P001', 6990,  10990, true,  true,  false, false, true),
  ('P002', 10990, 10990, true,  false, true,  true,  true),
  ('P003', 13990, 13990, true,  false, true,  true,  true),
  ('P004', 18990, 18990, true,  false, true,  true,  true),
  ('P005', 6990,  10990, true,  true,  false, false, true),
  ('P006', 10990, 10990, true,  false, true,  true,  true),
  ('P007', 10990, 10990, true,  false, true,  true,  true),
  ('P008', 13490, 13490, true,  false, true,  true,  true),
  ('P018', 6990,  10990, true,  true,  false, false, true),
  ('P019', 10990, 10990, true,  false, true,  true,  true),
  ('P020', 9990,  9990,  true,  false, true,  true,  true),
  ('P021', 11660, 11660, true,  false, true,  true,  true),
  ('P022', 6990,  10990, true,  true,  false, false, true),
  ('P023', 10990, 10990, true,  false, true,  true,  true),
  ('P024', 9490,  9490,  true,  false, true,  true,  true),
  ('P025', 10740, 10740, true,  false, true,  true,  true),
  ('P026', 6990,  10990, true,  true,  false, false, true),
  ('P027', 10990, 10990, true,  false, true,  true,  true),
  ('P028', 9190,  9190,  true,  false, true,  true,  true),
  ('P029', 10190, 10190, true,  false, true,  true,  true)
) AS v(codigo, precio_base, precio_normal, aplica_alta, aplica_salta, aplica_post_a_post, aplica_pre_a_post, precio_unico)
WHERE pp.codigo = v.codigo;

-- 2) Codigos que se retiran del catalogo (soft-delete, no estan en el CSV nuevo).
UPDATE precios_planes
SET activo = false
WHERE codigo IN ('P030','P031','P032','P033','P034','P050','P051','P052','P053');
