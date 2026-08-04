-- Endurece precio_unico después de la migración aditiva original
-- 20260731070000_add_precio_unico_a_precios_planes.
--
-- La semántica de negocio es booleana cerrada:
-- false = precio promocional con duración/precio_normal;
-- true  = precio_base permanente, sin duración ni precio_normal en textos.

UPDATE precios_planes
SET precio_unico = false
WHERE precio_unico IS NULL;

ALTER TABLE precios_planes
  ALTER COLUMN precio_unico SET DEFAULT false,
  ALTER COLUMN precio_unico SET NOT NULL;
