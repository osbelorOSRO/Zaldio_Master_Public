/**
 * Envelope comun que empujan baileys-ingress, fca-ingress y el webhook de
 * Meta a Q_META_MESSAGES/Q_META_CHANGES, y que messages.processor/
 * changes.processor consumen y reenvian (spread) hacia msg.delegation.
 */
export interface MessagePipelineJobPayload {
  externalEventId: string;
  actorExternalId: string;
  provider: string;
  objectType: string;
  pipeline: string;
  eventType: string;
  occurredAt: string;
  receivedAt?: string;
  payload: Record<string, unknown>;
  _otel?: Record<string, string>;
  [key: string]: unknown;
}

/**
 * Payload de Q_THREAD_MSG_DELEGATION, construido por
 * DelegationGateService.buildThreadDelegationPayload (shape rico con
 * thread/contact/actor/message anidados) — se tipa solo lo que
 * ThreadMsgDelegationProcessor lee directamente, el resto viaja abierto
 * porque se reenvia tal cual al webhook de N8N.
 */
export interface ThreadMsgDelegationJobPayload {
  externalEventId: string;
  actorExternalId: string;
  sessionId: string;
  provider?: string;
  objectType?: string;
  _otel?: Record<string, string>;
  [key: string]: unknown;
}

/** Job de Q_ACTOR_TRANSITIONS. */
export interface ActorTransitionJobPayload {
  actorExternalId: string;
  triggerExternalEventId?: string;
}
