/**
 * Errores TÉCNICOS del cliente HTTP a precheck-service (TASK-020).
 *
 * Contrato de borde crítico: un fallo técnico (timeout, 5xx, red caída,
 * circuito abierto, respuesta malformada) NUNCA se representa como un
 * resultado comercial ("no elegible"). `PrecheckTechnicalError` es un tipo
 * distinto y exclusivo para esos casos — TASK-021/022 deben capturarlo
 * explícitamente para diferenciar "el servicio falló" de "el cliente fue
 * rechazado" (sección 12.6.4 del diseño técnico v3).
 */

/** Código técnico de la falla. Lista abierta a futuras causas técnicas. */
export type PrecheckTechnicalErrorCode =
  | 'TIMEOUT'
  | 'HTTP_5XX'
  | 'NETWORK'
  | 'CIRCUIT_OPEN'
  | 'BAD_RESPONSE'
  | 'CONFIG';

export interface PrecheckTechnicalErrorOptions {
  readonly httpStatus?: number;
  readonly cause?: unknown;
}

export class PrecheckTechnicalError extends Error {
  readonly code: PrecheckTechnicalErrorCode;
  readonly httpStatus?: number;
  readonly cause?: unknown;

  constructor(
    code: PrecheckTechnicalErrorCode,
    message: string,
    options?: PrecheckTechnicalErrorOptions,
  ) {
    super(message);
    this.name = 'PrecheckTechnicalError';
    this.code = code;
    this.httpStatus = options?.httpStatus;
    this.cause = options?.cause;
    Object.setPrototypeOf(this, PrecheckTechnicalError.prototype);
  }
}
