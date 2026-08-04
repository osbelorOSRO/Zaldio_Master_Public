-- Bug encontrado en vivo 2026-08-01: un cliente que contrapropuso "Plan
-- para 5 lineas de 450 gigas" a la oferta default (sin_clasificar's propia
-- oferta_default_close) se clasificó correctamente como REJECTION con
-- objectionType real ("cantidad_lineas") — pero esa transición iba directo
-- a handoff_directo (razón EXPLICIT_REQUEST, ni siquiera la correcta),
-- saltándose la negociación por completo. Los 4 trámites reales (ver
-- postpago.go's propio offer_close) ya prueban el patrón correcto:
-- REJECTION -> resolve_objection (contraoferta/defensa, escala recién al
-- 2º intento sin resolver). oferta_default_close ahora sigue el mismo
-- patrón, vía su propio resolve_oferta_objection (ya existía, ya lo usaba
-- LATERAL_QUESTION).
--
-- Verificado byte a byte contra `go run ./cmd/simplifica-artifacts` antes
-- de escribir esta migración: único diff.

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(
      definition,
      '{nodes,oferta_default_close,transitions,REJECTION}',
      '"resolve_oferta_objection"'::jsonb,
      false
    ),
    updated_at = now()
WHERE flow_id = 'sin_clasificar'
  AND status = 'published';
