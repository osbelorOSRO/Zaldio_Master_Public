import { BusinessOutcome } from '../constants/evaluation.constants';
import {
  PrecheckCommercialDecision,
  PrecheckDecisionResult,
} from '../precheck/precheck.types';

/**
 * Deriva `commercial_checks.business_outcome` (sección 9.1) a partir de la
 * decisión cruda de precheck-service, de forma conservadora — técnico ≠
 * comercial SIEMPRE (TASK-022). Solo se llama tras un `GET /decisions`
 * exitoso; una `PrecheckTechnicalError` nunca llega hasta acá.
 *
 * - salto_rut: `decision.isEligible` decide directamente.
 * - salto_rut_linea: elegible solo si Check 1 (RUT) Y Check 2 (línea
 *   Movistar prepago confirmada) pasan ambos.
 * - habilitacion/portabilidad: el shape de la decisión es dueño de
 *   precheck-service. Si no trae un campo `isEligible`-like claro, se
 *   devuelve `null` en vez de fabricar un resultado — la decisión cruda
 *   igual queda persistida en `result`.
 */
export function deriveBusinessOutcome(
  result: PrecheckDecisionResult,
): BusinessOutcome | null {
  switch (result.mode) {
    case 'salto_rut':
      return result.decision.isEligible ? 'eligible' : 'not_eligible';

    case 'salto_rut_linea':
      return result.decision.rutCheck.isEligible &&
        result.decision.lineCheck.isConfirmedMovistarPrepago
        ? 'eligible'
        : 'not_eligible';

    case 'habilitacion':
    case 'portabilidad':
      return deriveFromRawDecision(result.decision);

    default: {
      const exhaustive: never = result;
      throw new Error(
        `mode desconocido derivando business_outcome: ${JSON.stringify(exhaustive)}`,
      );
    }
  }
}

/** Nombres candidatos, camelCase o snake_case — sin asumir el shape exacto. */
const ISELIGIBLE_KEYS = ['isEligible', 'is_eligible'] as const;

/** Códigos de razón que indican que la línea NO es portable (check_2). */
const LINE_NOT_ELIGIBLE_CODES = [
  'LINE_NOT_ELIGIBLE',
  'NOT_ELIGIBLE',
  'LINE_NOT_PORTABLE',
] as const;

function deriveFromRawDecision(
  decision: PrecheckCommercialDecision,
): BusinessOutcome | null {
  // check_1 habilitacion: isEligible explícito
  for (const key of ISELIGIBLE_KEYS) {
    const value = decision[key];
    if (typeof value === 'boolean') {
      return value ? 'eligible' : 'not_eligible';
    }
  }
  // check_2 portabilidad: rutEligible && allPhonesEligible (precheck
  // build_portability_postpaid_decision). allPhonesEligible es true cuando
  // todas las líneas son portables; false cuando al menos una NO.
  if (
    typeof decision.rutEligible === 'boolean' &&
    typeof decision.allPhonesEligible === 'boolean'
  ) {
    return decision.rutEligible && decision.allPhonesEligible
      ? 'eligible'
      : 'not_eligible';
  }
  // Fallback: reasonCode de portabilidad (LINE_NOT_ELIGIBLE etc.)
  const reasonCode = decision.reasonCode ?? decision.reason_code;
  if (typeof reasonCode === 'string') {
    const upper = reasonCode.toUpperCase();
    for (const notEligibleCode of LINE_NOT_ELIGIBLE_CODES) {
      if (upper === notEligibleCode || upper.includes(notEligibleCode)) {
        return 'not_eligible';
      }
    }
  }
  return null;
}
