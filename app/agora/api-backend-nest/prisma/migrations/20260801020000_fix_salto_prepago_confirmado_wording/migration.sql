-- Corrección en vivo 2026-08-01: "Entendido, sigamos con ese número
-- entonces." se muestra SIEMPRE al entrar a salto_prepago vía el árbol de
-- clasificación ambigua de postpago.go (clasificacion -> pregunta_linea_
-- nueva -> pregunta_ya_movistar -> pregunta_prepago_movistar, 4 preguntas
-- de sí/no) — es la única entrada de deriva_salto_prepago_confirmado. En
-- ese árbol el cliente nunca menciona un número; el número recién se pide
-- después, en salto_captura_numero (tras el Check 1 de RUT). "ese número"
-- presuponía algo que nunca se estableció. Reemplazado por un texto
-- genérico, mismo patrón que deriva_linea_nueva_confirmada_texto
-- ("Entendido, vamos con línea nueva entonces.").

UPDATE simplifica_text_catalog
SET content = 'Entendido, sigamos con salto prepago entonces.',
    updated_at = now()
WHERE text_id = 'deriva_salto_prepago_confirmado_texto'
  AND status = 'published';
