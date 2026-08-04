/**
 * Vocabulario cerrado de motivos de rechazo de un resultado tardío de
 * evaluación (TASK-023, diseño técnico SIMPLIFICA v3 sección 9.4). Debe
 * coincidir exactamente con el CHECK de `simplifica_processed_events.reason`
 * (migración 20260719000700) — cada valor corresponde 1:1 a una de las 6
 * validaciones de la sección 9.4, en el mismo orden:
 *
 * 1. `SESSION_MISMATCH`       — el callback no pertenece al hilo.
 * 2. `NOT_ACTIVE_EVALUATION`  — no coincide con `activeEvaluationId`.
 * 3. `FINGERPRINT_MISMATCH`   — el fingerprint no es el esperado.
 * 4. `SUPERSEDED`             — la evaluación fue reemplazada (9.3.1).
 * 5. `INCOMPATIBLE_NODE`      — el nodo actual no espera este resultado
 *    (checkpoint terminal — `isTerminalCheckpointStatus`).
 * 6. `ALREADY_PROCESSED`      — el eventId ya fue procesado (idempotencia).
 */
export const LATE_RESULT_REJECT_REASONS = [
  'SESSION_MISMATCH',
  'NOT_ACTIVE_EVALUATION',
  'FINGERPRINT_MISMATCH',
  'SUPERSEDED',
  'INCOMPATIBLE_NODE',
  'ALREADY_PROCESSED',
] as const;

export type LateResultRejectReason =
  (typeof LATE_RESULT_REJECT_REASONS)[number];

/**
 * Resultado tipado de `SimplificaLateResultGuardService.handleCallback`.
 * `applied: true` es el único caso en el que el evento de dominio se
 * publicó hacia el seam de inbox de SIMPLIFICA (sección 0.1 D4).
 */
export type LateResultGuardOutcome =
  | { readonly applied: true; readonly eventId: string }
  | {
      readonly applied: false;
      readonly reason: LateResultRejectReason;
      readonly eventId: string;
    };
