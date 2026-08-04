/**
 * Estados de `simplifica_checkpoints.status` (diseño técnico SIMPLIFICA v3,
 * sección 5.1.1 / A-P04). 'active' es el único estado no terminal: un
 * checkpoint terminal no vuelve a 'active' sin un evento explícito
 * (sección 21.2).
 */
export const CHECKPOINT_STATUSES = [
  'active',
  'completed',
  'not_eligible',
  'handed_off',
  'abandoned',
  'cancelled',
  'out_of_scope',
  'technical_failure',
] as const;

export type CheckpointStatus = (typeof CHECKPOINT_STATUSES)[number];

export const CHECKPOINT_TERMINAL_STATUSES: ReadonlySet<CheckpointStatus> =
  new Set([
    'completed',
    'not_eligible',
    'handed_off',
    'abandoned',
    'cancelled',
    'out_of_scope',
    'technical_failure',
  ]);

export function isTerminalCheckpointStatus(
  status: string,
): status is CheckpointStatus {
  return CHECKPOINT_TERMINAL_STATUSES.has(status as CheckpointStatus);
}

/** Nodo y flujo iniciales fijados en el bootstrap (sección 16.1, 16.10). */
export const SIMPLIFICA_INITIAL_NODE_ID = 'inicio';
export const SIMPLIFICA_UNCLASSIFIED_FLOW_ID = 'sin_clasificar';
