-- Add new text catalog entries for portabilidad_postpago flow (2026-07-25).

INSERT INTO simplifica_text_catalog (text_id, content, version, status)
VALUES
    ('postpago_clasificacion', '¿Tiene algún número con plan en otra compañía que quiera portar a Movistar?', 1, 'published'),
    ('postpago_captura_lineas', '¿El plan es para uno o más números de otra compañía?', 1, 'published'),
    ('postpago_captura_rut', 'Perfecto. ¿Me indica el RUT del titular?', 1, 'published'),
    ('postpago_captura_telefonos', 'Por favor escribe el número (o los números) que vas a portar a Movistar para evaluación de portabilidad.', 1, 'published'),
    ('postpago_cierre_oferta', 'Esta es la oferta que tenemos para ti. ¿Quieres continuar con esta oferta?', 1, 'published'),
    ('postpago_eligible', 'Tus líneas son portables. ¿Deseas avanzar con la contratación?', 1, 'published'),
    ('postpago_oferta_aceptada', '¡Excelente! Ya registramos toda tu información — RUT, número a portar y el plan que elegiste.', 1, 'published'),
    ('postpago_no_elegible', 'Lamentablemente, tu RUT no cumple con los requisitos de elegibilidad para contratar planes en Movistar en este momento. Si quieres intentar con otro RUT, puedes iniciar una nueva conversación.', 1, 'published'),
    ('postpago_fallback_linea_nueva', 'No pudimos portar esa(s) línea(s), pero podemos ofrecerte una línea nueva.', 1, 'published'),
    ('postpago_cancelado', 'Entendido, doy por cerrada tu atención, muchas gracias por escribirnos.', 1, 'published'),
    ('postpago_equipo_mencion_confirm', 'Entendido. ¿Continuamos con tu trámite de portabilidad a Movistar?', 1, 'published'),
    ('postpago_fallback_prepago', 'Entendido. Vamos con portabilidad prepago entonces.', 1, 'published')
ON CONFLICT (text_id, version) DO NOTHING;
