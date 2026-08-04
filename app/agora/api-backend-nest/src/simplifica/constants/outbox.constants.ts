/**
 * Estados de una acción de outbox propia de SIMPLIFICA (A-P07, sección 8.1).
 * No confundir con `automation_outbox.status` (3 estados, otro consumidor:
 * conversational-turn.repository.ts) — decisión de diseño ya tomada de no
 * reutilizar esa tabla porque SIMPLIFICA necesita estos 5 estados.
 */
export const OUTBOX_STATUSES = [
  'pending',
  'in_flight',
  'delivered',
  'failed',
  'dead_letter',
] as const;

export type OutboxStatus = (typeof OUTBOX_STATUSES)[number];

/** Vocabulario cerrado de acciones declarativas (sección 4). */
export const ACTION_TYPES = [
  'SEND_TEXT',
  'RENDER_TEXT',
  'RENDER_PENDING_FOCUS',
  'PERSIST_SLOT',
  'REQUEST_EVALUATION',
  'CANCEL_EVALUATION',
  'CREATE_HANDOFF',
  'SET_TIMER',
  'CANCEL_TIMER',
  'CLOSE_THREAD',
  'PRESENT_OFFER',
  'RECORD_OFFER_DECISION',
] as const;

export type ActionType = (typeof ACTION_TYPES)[number];
