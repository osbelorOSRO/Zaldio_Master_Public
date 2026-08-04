export const Q_META_MESSAGES = 'q_meta_messages';
export const Q_META_CHANGES = 'q_meta_changes';
export const Q_MSG_DELEGATION = 'q_msg_delegation';
export const Q_THREAD_MSG_DELEGATION = 'q_thread_msg_delegation';
export const Q_ACTOR_TRANSITIONS = 'q_actor_transitions';
export const Q_QUEUE_SLA = 'q_queue_sla';
/**
 * SIMPLIFICA — recuperación de evaluaciones/callbacks (TASK-024,
 * rediseñado ADR_SIMPLIFICA_PRECHECK_ENTREGA_EVENT_DRIVEN_2026-07-28: cero
 * polling. Job por-evento (un fallo agenda su propio reintento con delay,
 * nunca un barrido periódico) + un sweep único al arrancar el proceso para
 * cubrir lo que un crash pudo dejar a medias sin disparar ningún evento.
 */
export const Q_SIMPLIFICA_RECONCILE = 'q_simplifica_reconcile';
