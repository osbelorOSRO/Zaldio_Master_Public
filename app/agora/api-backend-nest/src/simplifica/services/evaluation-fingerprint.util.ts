import { createHash } from 'crypto';

/**
 * Fingerprint de una evaluación (sección 9.3): representa los datos de los
 * que depende un commercial_check. Ejemplo conceptual del diseño técnico:
 * `sha256(sessionId + flowId + rut + sorted(lines) + mode)`.
 */
export function computeEvaluationFingerprint(input: {
  sessionId: string;
  flowId: string;
  rut?: string | null;
  lines?: readonly string[] | null;
  mode?: string | null;
  lineCount?: number | null;
}): string {
  const sortedLines = [...(input.lines ?? [])].sort();
  const raw = [
    input.sessionId,
    input.flowId,
    input.rut ?? '',
    sortedLines.join(','),
    input.mode ?? '',
    input.lineCount ?? '',
  ].join('|');
  return createHash('sha256').update(raw).digest('hex');
}

/** Fingerprint del valor normalizado de un slot individual (detección de no-op). */
export function computeSlotValueFingerprint(normalizedValue: unknown): string {
  return createHash('sha256')
    .update(JSON.stringify(normalizedValue))
    .digest('hex');
}
