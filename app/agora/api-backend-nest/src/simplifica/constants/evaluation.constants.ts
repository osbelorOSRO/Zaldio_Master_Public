/**
 * Ciclo de vida de una evaluación externa (`commercial_checks.evaluation_status`,
 * diseño técnico SIMPLIFICA v3, sección 9.1). Distinto de `commercial_checks.status`
 * (legacy, consumido por src/meta-inbox/repositories/conversational-turn.repository.ts).
 */
export const EVALUATION_STATUSES = [
  'requested',
  'queued',
  'processing',
  'completed',
  'failed',
  'timed_out',
  'cancelled',
  'superseded',
] as const;

export type EvaluationStatus = (typeof EVALUATION_STATUSES)[number];

/**
 * Estados "vigentes" (sección 9.3.1 / AC1 de TASK-021): a lo sumo una
 * evaluación vigente por `input_fingerprint`, enforced también a nivel de BD
 * por `commercial_checks_live_fingerprint_uq`. Debe coincidir exactamente
 * con el WHERE de ese índice parcial.
 */
export const LIVE_EVALUATION_STATUSES: readonly EvaluationStatus[] = [
  'requested',
  'queued',
  'processing',
  'completed',
];

/**
 * Estados terminales de una evaluación: una vez alcanzados, ni el receptor
 * del push (`PrecheckWebhookController`) ni ningún reintento vuelven a
 * escribir el resultado — solo aseguran (idempotente) que el callback a
 * SIMPLIFICA exista. También usado por el sweep de arranque (TASK-024) para
 * distinguir evaluaciones activas de las ya resueltas.
 */
export const TERMINAL_EVALUATION_STATUSES: ReadonlySet<EvaluationStatus> =
  new Set(['completed', 'failed', 'timed_out', 'cancelled', 'superseded']);

export function isTerminalEvaluationStatus(
  status: string | null,
): status is EvaluationStatus {
  return (
    !!status && TERMINAL_EVALUATION_STATUSES.has(status as EvaluationStatus)
  );
}

/**
 * Resultado comercial (sección 9.1) — SIEMPRE separado de `evaluation_status`.
 * Una falla técnica nunca se representa acá: es evaluation_status=failed/
 * timed_out con business_outcome NULL.
 */
export const BUSINESS_OUTCOMES = [
  'eligible',
  'not_eligible',
  'partial',
] as const;

export type BusinessOutcome = (typeof BUSINESS_OUTCOMES)[number];

/**
 * Mensaje único enviado directo por backend (bypass de SIMPLIFICA, mismo
 * mecanismo que el saludo de bienvenida — `MetaInboxService.sendSystemText`)
 * al activar el gate de entrada de una evaluación (corrección 2026-08-01).
 * Transversal a los 4 trámites: se manda una sola vez, en el único punto
 * compartido donde se crea cualquier evaluación
 * (`SimplificaEvaluationRequestService.requestEvaluation`, outcome
 * `created`) — nunca en `reused`/`resumeRequestedEvaluation`, para no
 * duplicar el mensaje en un reintento de la misma evaluación.
 */
export const EVALUATION_GATE_MESSAGE_TEXT =
  'Vamos a evaluar tus datos, en un momento te comento el resultado.';
