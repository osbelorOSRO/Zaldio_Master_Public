export const THREAD_STATUSES = ['OPEN', 'ARCHIVED', 'CLOSED'] as const;
export type ThreadStatus = (typeof THREAD_STATUSES)[number];

// Fase B (2026-08-01, alcance "salida de N8N, datos de contacto y análisis
// de lead"): 'N8N' retirado como valor asignable — la lógica de delegación
// ya no depende de un enum N8N para nada, ni siquiera como rama muerta.
// Hilos históricos que ya quedaron con attention_mode='N8N' en la columna
// no se reescriben (no es una migración de datos, solo deja de asignarse).
export const ATTENTION_MODES = ['HUMAN', 'SYSTEM', 'SIMPLIFICA'] as const;
export type AttentionMode = (typeof ATTENTION_MODES)[number];

/** Estados desde los que un thread puede tomarse/asignarse/liberarse. */
export const ASSIGNABLE_THREAD_STATUSES = ['OPEN'] as const;
