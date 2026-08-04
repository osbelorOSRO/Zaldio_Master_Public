/**
 * Los 3 artefactos administrados vía API (sección 11 / TASK-055): flujo,
 * texto, prompt. "schema" queda deliberadamente fuera — no es publicable
 * vía API, se fija por deploy del binario (ver corrección 2026-07-20 en la
 * sección 11 del diseño técnico).
 */
export const SIMPLIFICA_ARTIFACT_TYPES = ['texto', 'flujo', 'prompt'] as const;

export type SimplificaArtifactType = (typeof SIMPLIFICA_ARTIFACT_TYPES)[number];

export function isSimplificaArtifactType(
  value: string,
): value is SimplificaArtifactType {
  return (SIMPLIFICA_ARTIFACT_TYPES as readonly string[]).includes(value);
}

/**
 * Ciclo de vida único compartido por los 3 artefactos administrados
 * (sección 11): draft → validated → approved → published → deprecated →
 * rolled_back. `published` tiene 2 transiciones válidas: a `deprecated`
 * (ya no se ofrece a hilos nuevos, pero sigue existiendo) o directo a
 * `rolled_back` (sección 11.2 — el endpoint de rollback documentado en
 * 16.13 permite este salto sin pasar por `deprecated`).
 */
export const SIMPLIFICA_LIFECYCLE_STATUSES = [
  'draft',
  'validated',
  'approved',
  'published',
  'deprecated',
  'rolled_back',
] as const;

export type SimplificaLifecycleStatus =
  (typeof SIMPLIFICA_LIFECYCLE_STATUSES)[number];

const VALID_TRANSITIONS: Record<
  SimplificaLifecycleStatus,
  readonly SimplificaLifecycleStatus[]
> = {
  draft: ['validated'],
  validated: ['approved'],
  approved: ['published'],
  published: ['deprecated', 'rolled_back'],
  deprecated: ['rolled_back'],
  rolled_back: [],
};

export function isValidLifecycleTransition(
  from: string,
  to: SimplificaLifecycleStatus,
): boolean {
  const allowed = VALID_TRANSITIONS[from as SimplificaLifecycleStatus];
  return allowed !== undefined && allowed.includes(to);
}

/** Tipos de acción administrativa auditada en `simplifica_admin_audit` (16.14). */
export const SIMPLIFICA_ADMIN_AUDIT_ACTION_TYPES = [
  'flow_migration',
  'artifact_publish',
  'artifact_rollback',
] as const;

export type SimplificaAdminAuditActionType =
  (typeof SIMPLIFICA_ADMIN_AUDIT_ACTION_TYPES)[number];
