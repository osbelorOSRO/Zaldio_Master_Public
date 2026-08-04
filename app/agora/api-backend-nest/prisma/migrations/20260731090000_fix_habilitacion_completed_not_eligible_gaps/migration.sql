-- Corrección en vivo 2026-07-31, mismo día que la migración anterior
-- (20260731080000): el usuario detectó que remover ln_no_elegible solo
-- arregló la pata técnica (EVALUATION_FAILED). Quedaron dos huecos
-- separados, ambos sobre "completado" != "elegible" (regla explícita del
-- usuario: "recuerda una cosa es que se complete el check y otra que no sea
-- elegible, son cosas diferentes no se pueden igualar"):
--
-- 1. linea_nueva.ln_wait_habilitacion NUNCA tuvo un gate ChecksEligibility
--    (a diferencia del wait_check1 de los otros 3 trámites). Un
--    EVALUATION_COMPLETED genuino con isEligible:false por un motivo no
--    relacionado a crédito (ChecksCreditLimit solo cubre el caso de
--    crédito) caía directo en la transición plana EVALUATION_COMPLETED ->
--    ln_present_offer: se le presentaba una oferta a un cliente al que
--    recién se le dijo que no califica — peor que el silencio original.
--    Se agrega ChecksEligibility/eligibilityFailNode -> ln_no_elegible
--    (recreado, ahora informado: RENDER_TEXT + terminal, nunca el
--    NodeTerminal mudo que existía antes de la migración anterior).
--
-- 2. portabilidad_prepago.pp_no_elegible SÍ tenía el gate ChecksEligibility
--    ya wireado (a diferencia de linea_nueva), pero el nodo destino era un
--    NodeTerminal puro — cero acciones, silencio total. Mismo bug que ya se
--    había corregido para postpago (no_elegible) y salto_prepago
--    (salto_rut_no_elegible), pero faltó corregirlo acá. Se convierte en
--    action(RENDER_TEXT) -> pp_terminal_no_elegible, mismo patrón que los
--    otros 3.
--
-- Verificado byte a byte contra `go run ./cmd/simplifica-artifacts` antes de
-- escribir esta migración: estos son los únicos diffs en ambos flujos.

INSERT INTO simplifica_text_catalog (text_id, version, content, status, created_at, updated_at)
VALUES
  ('ln_no_elegible_generico', 1, 'Lamentablemente no podemos continuar con la contratación de la línea nueva en este momento. Si quieres intentar con otro RUT, escríbenos por favor.', 'published', now(), now())
ON CONFLICT (text_id, version) DO UPDATE SET
  content = EXCLUDED.content,
  status = 'published',
  updated_at = now();

-- linea_nueva: agrega el gate ChecksEligibility/eligibilityFailNode a
-- ln_wait_habilitacion, y recrea ln_no_elegible como nodo informado.
UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
      jsonb_set(definition, '{nodes,ln_wait_habilitacion,checksEligibility}', 'true'::jsonb, true),
      '{nodes,ln_wait_habilitacion,eligibilityFailNode}', '"ln_no_elegible"'::jsonb, true
    ),
    updated_at = now()
WHERE flow_id = 'linea_nueva'
  AND status = 'published';

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
      jsonb_set(definition, '{nodes,ln_no_elegible}',
        '{"type": "action", "actions": [{"type": "RENDER_TEXT", "payload": {"textId": "ln_no_elegible_generico"}}], "next": "ln_terminal_no_elegible"}'::jsonb, true),
      '{nodes,ln_terminal_no_elegible}', '{"type": "terminal", "terminalStatus": "NOT_ELIGIBLE"}'::jsonb, true
    ),
    updated_at = now()
WHERE flow_id = 'linea_nueva'
  AND status = 'published';

-- portabilidad_prepago: convierte pp_no_elegible en un nodo informado
-- (mismo patrón action+terminal que postpago/salto_prepago) en vez del
-- NodeTerminal mudo.
UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
      jsonb_set(definition, '{nodes,pp_no_elegible}',
        '{"type": "action", "actions": [{"type": "RENDER_TEXT", "payload": {"textId": "postpago_no_elegible"}}], "next": "pp_terminal_no_elegible"}'::jsonb, true),
      '{nodes,pp_terminal_no_elegible}', '{"type": "terminal", "terminalStatus": "NOT_ELIGIBLE"}'::jsonb, true
    ),
    updated_at = now()
WHERE flow_id = 'portabilidad_prepago'
  AND status = 'published';
