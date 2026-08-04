-- Corrige dos textos de "temas recurrentes sin oportunidad comercial"
-- (diseno_tecnico_simplifica_v3.md §12.7) que estaban marcados como
-- "verbatim approved" en internal/flows/temas_recurrentes.go pero no
-- coincidían con el texto citado textualmente (entre comillas) en el
-- documento de diseño:
--
--   - equipo_mencion_texto (§12.7.2): al texto implementado le faltaba la
--     mitad del contenido aprobado — la parte que redirige al cliente a
--     sucursales/app Mi Movistar/página web, donde sí puede conseguir
--     equipo.
--   - cambioplan_deriva (§12.7.3): era una paráfrasis (con emoji y
--     formato distinto), no el texto citado.
--
-- Contraparte de simplifica-service's internal/flows/temas_recurrentes.go
-- (mismo cambio, mismos text_id) — ver ese archivo para el detalle.

UPDATE simplifica_text_catalog
SET content = 'Lo siento, pero en este canal de atención no tenemos ofertas de equipos, solo tenemos ofertas de planes móviles. Las ofertas de equipo solo están disponibles en nuestras sucursales, la tienda en la app Mi Movistar o página web oficial.',
    updated_at = now()
WHERE text_id = 'equipo_mencion_texto'
  AND status = 'published';

UPDATE simplifica_text_catalog
SET content = 'Entiendo que el número para el cual quieres el plan en oferta es un plan activo de Movistar. Para hacer el cambio de plan debes llamar a la línea 600 600 3000 y hacer esa solicitud directamente, ya que este canal solo da soporte a ventas de planes móviles, no a modificaciones de planes.',
    updated_at = now()
WHERE text_id = 'cambioplan_deriva'
  AND status = 'published';
