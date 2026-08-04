-- Cambio de negocio confirmado en vivo por el usuario 2026-07-31: algunos
-- planes ahora tienen un precio único y permanente (precio_base), sin
-- promoción de duración limitada ni un precio_normal posterior. Este flag
-- explícito por fila sigue el mismo patrón que aplica_alta/aplica_salta/
-- tiene_redes_libres en esta misma tabla — nunca se infiere de otros
-- campos (ej. precio_normal = precio_base sería ambiguo/frágil).
--
-- Default false: aditivo, no cambia el comportamiento de ningún plan ya
-- cargado.

ALTER TABLE precios_planes
  ADD COLUMN precio_unico BOOLEAN DEFAULT false;
