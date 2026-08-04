import { HttpException } from '@nestjs/common';

/**
 * Sobre de error único de las operaciones SIMPLIFICA (diseño técnico v3,
 * sección 16.8): { code, message, retryable, details }.
 */
export type SimplificaErrorCode =
  | 'VALIDATION_ERROR'
  | 'NOT_FOUND'
  | 'REVISION_CONFLICT'
  | 'CHECKPOINT_TERMINAL'
  | 'DUPLICATE_HANDOFF'
  | 'HANDOFF_PROJECTION_MISSING'
  | 'IDEMPOTENCY_KEY_REUSED'
  | 'RATE_LIMITED'
  | 'TEMPORARY_BACKEND_FAILURE';

const HTTP_STATUS_BY_CODE: Record<SimplificaErrorCode, number> = {
  VALIDATION_ERROR: 422,
  NOT_FOUND: 404,
  REVISION_CONFLICT: 409,
  // Extensión no listada explícitamente en la tabla de la sección 16.8:
  // un checkpoint terminal rechaza nuevas transiciones (sección 21.2).
  // Reutiliza 409 por ser, igual que REVISION_CONFLICT, un conflicto de
  // estado — nunca reintentable porque el estado no vuelve a 'active' solo.
  CHECKPOINT_TERMINAL: 409,
  DUPLICATE_HANDOFF: 409,
  HANDOFF_PROJECTION_MISSING: 409,
  IDEMPOTENCY_KEY_REUSED: 409,
  RATE_LIMITED: 429,
  TEMPORARY_BACKEND_FAILURE: 503,
};

const RETRYABLE_BY_CODE: Record<SimplificaErrorCode, boolean> = {
  VALIDATION_ERROR: false,
  NOT_FOUND: false,
  REVISION_CONFLICT: true,
  CHECKPOINT_TERMINAL: false,
  DUPLICATE_HANDOFF: false,
  HANDOFF_PROJECTION_MISSING: false,
  IDEMPOTENCY_KEY_REUSED: false,
  RATE_LIMITED: true,
  TEMPORARY_BACKEND_FAILURE: true,
};

export class SimplificaDomainException extends HttpException {
  readonly code: SimplificaErrorCode;
  readonly retryable: boolean;
  readonly details: Record<string, unknown>;

  constructor(
    code: SimplificaErrorCode,
    message: string,
    details: Record<string, unknown> = {},
  ) {
    const retryable = RETRYABLE_BY_CODE[code];
    super({ code, message, retryable, details }, HTTP_STATUS_BY_CODE[code]);
    this.code = code;
    this.retryable = retryable;
    this.details = details;
  }
}
