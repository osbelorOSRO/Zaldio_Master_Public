/**
 * Slots de SIMPLIFICA (diseño técnico v3, sección 16.3 + TASK-007).
 *
 * CAP explícitamente NO es un slot de SIMPLIFICA (corrección 2026-07-19,
 * ver TASK-007) — lo gestiona el agente humano después del handoff. No
 * agregar 'cap' a esta lista ni a ningún DTO/endpoint de slots.
 */
export const SLOT_TYPES = [
  'rut',
  'lineas',
  'cantidad_lineas',
  'tramite',
  'oferta_seleccionada',
  'telefono',
] as const;

export type SlotType = (typeof SLOT_TYPES)[number];

/**
 * Slots de los que depende el fingerprint de una evaluación (sección 9.3:
 * `sha256(sessionId + flowId + rut + sorted(lines) + mode)`). Corregir
 * cualquiera de estos invalida la evaluación activa asociada al hilo
 * (sección 9.3.1). `oferta_seleccionada` no participa del fingerprint de
 * elegibilidad — se elige después de que la evaluación ya corrió.
 */
export const EVALUATION_DEPENDENT_SLOT_TYPES: ReadonlySet<SlotType> = new Set([
  'rut',
  'lineas',
  'cantidad_lineas',
  'tramite',
]);

/** checkType de `commercial_checks` afectado por cada slot dependiente. */
export const SLOT_TO_CHECK_TYPE: Partial<Record<SlotType, 'rut' | 'lineas'>> = {
  rut: 'rut',
  lineas: 'lineas',
  cantidad_lineas: 'lineas',
};
