import { SimplificaDomainException } from '../errors/simplifica-domain.exception';

/**
 * Normalización y validación sintáctica de slots (sección 1.2 / 16.3 del
 * diseño técnico). Backend revalida siempre — no confía ciegamente en el
 * extractor de SIMPLIFICA ("422 VALIDATION_ERROR si el formato/dígito
 * verificador no es válido").
 */

function computeRutCheckDigit(bodyDigits: string): string {
  let sum = 0;
  let multiplier = 2;
  for (let i = bodyDigits.length - 1; i >= 0; i--) {
    sum += Number(bodyDigits[i]) * multiplier;
    multiplier = multiplier === 7 ? 2 : multiplier + 1;
  }
  const remainder = 11 - (sum % 11);
  if (remainder === 11) return '0';
  if (remainder === 10) return 'K';
  return String(remainder);
}

export interface NormalizedRut {
  /** "12345678-9", cuerpo sin puntos, guion, dv en mayúscula. */
  formatted: string;
  body: string;
  dv: string;
}

export function normalizeAndValidateRut(raw: string): NormalizedRut {
  const stripped = String(raw ?? '')
    .toUpperCase()
    .replace(/[^0-9K]/g, '');
  if (stripped.length < 2) {
    throw new SimplificaDomainException(
      'VALIDATION_ERROR',
      'RUT con formato inválido',
      { slotType: 'rut', raw },
    );
  }
  const body = stripped.slice(0, -1);
  const dv = stripped.slice(-1);
  if (!/^\d{7,8}$/.test(body) || !/^[0-9K]$/.test(dv)) {
    throw new SimplificaDomainException(
      'VALIDATION_ERROR',
      'RUT con formato inválido',
      { slotType: 'rut', raw },
    );
  }
  if (computeRutCheckDigit(body) !== dv) {
    throw new SimplificaDomainException(
      'VALIDATION_ERROR',
      'Dígito verificador de RUT inválido',
      { slotType: 'rut', raw },
    );
  }
  return { formatted: `${body}-${dv}`, body, dv };
}

export interface NormalizedLineas {
  formatted: string[];
}

/** Números móviles chilenos: 9 dígitos (con o sin 9 inicial/prefijo +56). */
export function normalizeAndValidateLineas(raw: string): NormalizedLineas {
  // Separa por coma/punto y coma únicamente — el espacio es válido *dentro*
  // de un número (p.ej. "+56 9 1234 5678"), no como separador entre líneas.
  const candidates = String(raw ?? '')
    .split(/[,;]+/)
    .map((c) => c.replace(/[^\d]/g, ''))
    .map((c) => (c.startsWith('56') && c.length === 11 ? c.slice(2) : c))
    .filter((c) => c.length > 0);

  if (candidates.length === 0) {
    throw new SimplificaDomainException(
      'VALIDATION_ERROR',
      'Se requiere al menos un número de línea',
      { slotType: 'lineas', raw },
    );
  }
  const invalid = candidates.filter((c) => !/^9?\d{8}$/.test(c));
  if (invalid.length > 0) {
    throw new SimplificaDomainException(
      'VALIDATION_ERROR',
      'Número de línea con formato inválido',
      { slotType: 'lineas', raw, invalid },
    );
  }
  const normalized = candidates.map((c) => (c.length === 8 ? `9${c}` : c));
  return { formatted: [...new Set(normalized)] };
}

export function normalizeAndValidateCantidadLineas(raw: string): number {
  const normalizedRaw = String(raw ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');
  const textualNumbers: Record<string, number> = {
    un: 1,
    una: 1,
    uno: 1,
    dos: 2,
    tres: 3,
    cuatro: 4,
    cinco: 5,
    seis: 6,
    siete: 7,
    ocho: 8,
    nueve: 9,
    diez: 10,
    once: 11,
    doce: 12,
    trece: 13,
    catorce: 14,
    quince: 15,
    dieciseis: 16,
    diecisiete: 17,
    dieciocho: 18,
    diecinueve: 19,
    veinte: 20,
  };
  const value = textualNumbers[normalizedRaw] ?? Number(normalizedRaw);
  if (!Number.isInteger(value) || value < 1 || value > 20) {
    throw new SimplificaDomainException(
      'VALIDATION_ERROR',
      'Cantidad de líneas inválida',
      { slotType: 'cantidad_lineas', raw },
    );
  }
  return value;
}

export function normalizeAndValidateTramite(raw: string): string {
  const value = String(raw ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, '_');
  if (!/^[a-z0-9_]+$/.test(value)) {
    throw new SimplificaDomainException(
      'VALIDATION_ERROR',
      'Trámite con formato inválido',
      { slotType: 'tramite', raw },
    );
  }
  return value;
}

export function normalizeAndValidateOfertaSeleccionada(raw: string): string {
  const value = String(raw ?? '')
    .trim()
    .toUpperCase();
  if (!/^[A-Z0-9_-]{1,20}$/.test(value)) {
    throw new SimplificaDomainException(
      'VALIDATION_ERROR',
      'Código de oferta con formato inválido',
      { slotType: 'oferta_seleccionada', raw },
    );
  }
  return value;
}
