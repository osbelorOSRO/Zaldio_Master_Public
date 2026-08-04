/**
 * Recuperación de evaluaciones/callbacks (TASK-024, rediseñado por
 * ADR_SIMPLIFICA_PRECHECK_ENTREGA_EVENT_DRIVEN_2026-07-28 — cero polling,
 * cero barrido periódico). Cada fallo agenda su propio reintento por evento
 * (job de BullMQ con delay); el único mecanismo restante ligado al arranque
 * del proceso, no a un timer, es el sweep único de
 * `SimplificaEvaluationReconcileProcessor.onApplicationBootstrap`, que cubre
 * lo que un crash pudo dejar a medias sin disparar ningún evento.
 */

/** Job de reintento por evento para "POST /validate a precheck falló" (evaluation-request.service.ts). */
export const SIMPLIFICA_EVALUATION_RETRY_JOB_NAME =
  'simplifica.reconcile.evaluation-retry';

/** Job de reintento por evento para "entrega de callback a SIMPLIFICA falló" (evaluation-completion.service.ts). */
export const SIMPLIFICA_CALLBACK_RETRY_JOB_NAME =
  'simplifica.reconcile.callback-retry';

/**
 * Job de deadline por evento (agendado UNA vez al obtener un `precheckJobId`
 * real, en `evaluation-request.service.ts`) para el caso que ningún otro
 * mecanismo cubre: precheck-service ya aceptó el job pero su propio proceso
 * muere por completo antes de avisar nada — ni push, ni siquiera su propio
 * watchdog interno llega a marcarlo, porque ese watchdog tampoco corre si el
 * proceso está muerto. Nunca es un timer recurrente: cada evaluación agenda
 * como máximo un job inicial y, si hace falta, UNA única extensión — ver
 * `SimplificaEvaluationReconcileProcessor.processEvaluationDeadline`.
 */
export const SIMPLIFICA_EVALUATION_DEADLINE_JOB_NAME =
  'simplifica.reconcile.evaluation-deadline';

/**
 * Margen antes del primer chequeo activo de liveness: 5 min (mismo
 * TimeoutSeconds que ya declaran los 7 wait_external de simplifica-service
 * que dependen de un check de precheck) + 1 min para dejarle tiempo a su
 * propio watchdog+push_worker a completar el camino feliz normal antes de
 * que backend decida investigar por su cuenta.
 */
export const EVALUATION_DEADLINE_BASE_DELAY_MS = 6 * 60 * 1000;

/** Única extensión si /status devuelve "processing": una vuelta de gracia corta. */
export const EVALUATION_DEADLINE_PROCESSING_GRACE_MS = 60 * 1000;

/**
 * Estimación conservadora de cuánto puede tardar un turno de cola en
 * precheck-service — mismo TTL que su propio watchdog (MAX_TTL_SECONDS).
 * Si /status devuelve "queued" con `queuePosition: N`, la única extensión
 * permitida espera `min(N, EVALUATION_DEADLINE_MAX_QUEUE_TURNS) × este valor`
 * en vez de asumir falla solo porque hay cola.
 */
export const EVALUATION_DEADLINE_PER_TURN_MS = 5 * 60 * 1000;

/** Tope de turnos de cola a esperar antes de cerrar como falla técnica igual. */
export const EVALUATION_DEADLINE_MAX_QUEUE_TURNS = 3;

/**
 * Opciones de reintento nativas de BullMQ para el job de creación de
 * evaluación — no hay backoff propio en `commercial_checks` (a diferencia
 * de los callbacks), así que BullMQ gestiona attempts/backoff directamente.
 * Tope ~10 min entre el primer y el último intento antes de cerrar la fila
 * como falla técnica (`SimplificaEvaluationReconcileProcessor.processEvaluationRetry`).
 */
export const EVALUATION_RETRY_JOB_OPTS = {
  attempts: 8,
  backoff: { type: 'exponential' as const, delay: 5_000 },
};

/** "Sin actualización reciente" para el sweep único de arranque. Configurable via `SIMPLIFICA_RECONCILE_STALE_MS`. */
export const DEFAULT_RECONCILE_STALE_MS = 5 * 60 * 1000; // 5 minutos

/** Tope de filas procesadas por el sweep de arranque. Configurable via `SIMPLIFICA_RECONCILE_BATCH_LIMIT`. */
export const DEFAULT_RECONCILE_BATCH_LIMIT = 50;

/**
 * Backoff de reintento de entrega de callbacks — persistido en
 * `simplifica_evaluation_callbacks` (attempts/next_attempt_at) para
 * auditoría, pero el disparo del reintento es siempre un job de BullMQ
 * agendado en el momento de la falla, nunca un sweep.
 */
export const DEFAULT_CALLBACK_BACKOFF_BASE_MS = 5_000;
export const DEFAULT_CALLBACK_BACKOFF_MAX_MS = 5 * 60 * 1000; // 5 minutos
export const DEFAULT_CALLBACK_MAX_ATTEMPTS = 10;
