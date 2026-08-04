-- precios_planes — reemplaza exclusión por inclusión explícita de trámite
-- (decisión del usuario, 2026-07-22). Los 2 flags viejos (excluye_alta,
-- excluye_portabilidad_postpago) solo cubrían 2 de los 4 trámites
-- comerciales de SIMPLIFICA — no había forma de marcar qué planes aplican a
-- salto de prepago a plan o a portabilidad prepago (ninguno de los dos
-- existía cuando se diseñó la tabla). Se reemplazan por 4 flags de
-- inclusión, uno por trámite: true = esta fila aplica a ese trámite.
--
--   aplica_alta         — línea nueva (12.6.3)
--   aplica_salta        — salto de prepago Movistar a plan (12.6.4)
--   aplica_post_a_post  — portabilidad desde otra compañía postpago a
--                         Movistar postpago (12.6.1)
--   aplica_pre_a_post   — portabilidad desde otra compañía prepago a
--                         Movistar postpago (12.6.2) — mismo destino que
--                         post_a_post, origen distinto; precheck-service ya
--                         distingue esto vía type: "postpago"|"prepago" por
--                         línea, no hace falta un modo nuevo ahí.
--
-- Backfill mecánico para los 2 trámites que ya existían (alta/portabilidad
-- postpago): la nueva columna es exactamente la negación de la vieja,
-- ningún dato se inventa. aplica_salta/aplica_pre_a_post quedan en NULL
-- para las filas existentes — ningún plan actual fue nunca ofrecido para
-- esos 2 trámites nuevos, hace falta cargar datos reales aparte (no se
-- asume ni se inventa acá).

ALTER TABLE precios_planes
  ADD COLUMN aplica_alta        boolean DEFAULT false,
  ADD COLUMN aplica_salta       boolean DEFAULT false,
  ADD COLUMN aplica_post_a_post boolean DEFAULT false,
  ADD COLUMN aplica_pre_a_post  boolean DEFAULT false;

UPDATE precios_planes
SET
  aplica_alta        = COALESCE(NOT excluye_alta, true),
  aplica_post_a_post = COALESCE(NOT excluye_portabilidad_postpago, true);

ALTER TABLE precios_planes
  DROP COLUMN excluye_alta,
  DROP COLUMN excluye_portabilidad_postpago;
