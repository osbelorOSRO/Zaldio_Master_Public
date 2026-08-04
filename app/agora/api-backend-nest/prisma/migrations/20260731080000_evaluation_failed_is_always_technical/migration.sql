-- Bug found live 2026-07-31 (real conversation): precheck-service's Chrome
-- browser crashed mid-scrape mid check_habilitacion — a technical failure,
-- not a business rejection — and landed on línea nueva's `ln_wait_habilitacion`
-- bare EVALUATION_FAILED transition, which pointed at `ln_no_elegible` (a
-- NodeTerminal that emits ZERO actions): total silence, no message, no
-- handoff. User's explicit instruction: "si se cae el precheck no sigo
-- respondiendo, sino informo que hay un error y delego a humano".
--
-- Systemic audit across all 4 commercial flows found the exact same shape in
-- 6 wait-nodes total: a plain `EVALUATION_FAILED` transition pointing at a
-- static, silent-or-misleading business-rejection target, when
-- EVALUATION_FAILED is — system-wide, confirmed both by an existing
-- engine.go comment and by this live case — EXCLUSIVELY a technical-failure
-- signal. Genuine business rejections always arrive as
-- EVALUATION_COMPLETED + an explicit business flag (clientMessage /
-- creditLimitOk / isConfirmedMovistarPrepago), read by each node's own
-- ChecksEligibility / ChecksCreditLimit / ChecksLineConfirmation /
-- ReasonCodeRedirects override — none of which this migration touches: a
-- real business rejection with its explicit flag still redirects exactly as
-- before (those overrides win AFTER the plain transition lookup, regardless
-- of what the plain target is).
--
-- Every affected flow already publishes a ready-made, correctly-worded
-- `*_handoff_tecnico` NodeHandoff{TECHNICAL_FAILURE} node (until now only
-- reachable via EVALUATION_TIMED_OUT) — this migration simply repoints the
-- plain EVALUATION_FAILED transition to it, same target OnTimeout already
-- uses, so a technical failure always informs the customer and hands off to
-- a human instead of going silent (or, for the two flows whose old target
-- happened to render text, misleadingly closing as a fake "not eligible"
-- verdict).
--
-- linea_nueva's ln_no_elegible node becomes fully orphaned by this change
-- (its only inbound edge was this same EVALUATION_FAILED transition) and is
-- removed. postpago's no_elegible, portabilidad_prepago's pp_no_elegible,
-- and salto_prepago's salto_rut_no_elegible are NOT removed — they remain
-- reachable via their nodes' own ChecksEligibility/EligibilityFailNode
-- override for a genuine EVALUATION_COMPLETED business rejection.
--
-- Verified byte-for-byte against `go run ./cmd/simplifica-artifacts` output
-- before writing this migration: the only diffs across all 4 flows are
-- exactly the 6 transition targets below plus ln_no_elegible's removal.

-- portabilidad_postpago
UPDATE simplifica_flow_catalog
SET definition = jsonb_set(definition, '{nodes,wait_check1,transitions,EVALUATION_FAILED}', '"handoff_tecnico"'::jsonb, false),
    updated_at = now()
WHERE flow_id = 'portabilidad_postpago'
  AND status = 'published';

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(definition, '{nodes,wait_check2,transitions,EVALUATION_FAILED}', '"handoff_tecnico"'::jsonb, false),
    updated_at = now()
WHERE flow_id = 'portabilidad_postpago'
  AND status = 'published';

-- linea_nueva
UPDATE simplifica_flow_catalog
SET definition = jsonb_set(definition, '{nodes,ln_wait_habilitacion,transitions,EVALUATION_FAILED}', '"ln_handoff_tecnico"'::jsonb, false),
    updated_at = now()
WHERE flow_id = 'linea_nueva'
  AND status = 'published';

UPDATE simplifica_flow_catalog
SET definition = definition #- '{nodes,ln_no_elegible}',
    updated_at = now()
WHERE flow_id = 'linea_nueva'
  AND status = 'published';

-- portabilidad_prepago
UPDATE simplifica_flow_catalog
SET definition = jsonb_set(definition, '{nodes,pp_wait_check1,transitions,EVALUATION_FAILED}', '"pp_handoff_tecnico"'::jsonb, false),
    updated_at = now()
WHERE flow_id = 'portabilidad_prepago'
  AND status = 'published';

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(definition, '{nodes,pp_wait_check2,transitions,EVALUATION_FAILED}', '"pp_handoff_tecnico"'::jsonb, false),
    updated_at = now()
WHERE flow_id = 'portabilidad_prepago'
  AND status = 'published';

-- salto_prepago
UPDATE simplifica_flow_catalog
SET definition = jsonb_set(definition, '{nodes,salto_wait_check1,transitions,EVALUATION_FAILED}', '"salto_handoff_tecnico"'::jsonb, false),
    updated_at = now()
WHERE flow_id = 'salto_prepago'
  AND status = 'published';

UPDATE simplifica_flow_catalog
SET definition = jsonb_set(definition, '{nodes,salto_wait_check2,transitions,EVALUATION_FAILED}', '"salto_handoff_tecnico"'::jsonb, false),
    updated_at = now()
WHERE flow_id = 'salto_prepago'
  AND status = 'published';
