import type { MetaInboxAssignmentView } from "@/types/metaInbox";

/** Query keys de React Query del dominio MetaInbox — fuente unica para no duplicar arreglos a mano. */
export const metaInboxKeys = {
  /** Prefijo sin filtros — usar para invalidar todas las combinaciones de filtro a la vez. */
  threadsAll: () => ["metaInbox", "threads"] as const,
  threads: (
    statusView: string,
    objectType: string,
    attentionMode: string,
    assignmentView: MetaInboxAssignmentView,
  ) => ["metaInbox", "threads", statusView, objectType, attentionMode, assignmentView] as const,
  messages: (sessionId: string | null) => ["metaInbox", "messages", sessionId] as const,
  queueAlerts: () => ["metaInbox", "queue-alerts"] as const,
  assignmentCandidates: (sessionId: string | null) =>
    ["metaInbox", "assignment-candidates", sessionId] as const,
  assignmentSettings: () => ["metaInbox", "thread-assignment"] as const,
  stickers: () => ["metaInbox", "stickers"] as const,
};
