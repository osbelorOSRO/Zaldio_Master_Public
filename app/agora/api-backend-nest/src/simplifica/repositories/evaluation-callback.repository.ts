import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma/prisma.service';
import { PrecheckMode } from '../precheck/precheck.types';
import { OutboxStatus } from '../constants/outbox.constants';

export type EvaluationCallbackRow = {
  callbackId: string;
  commercialCheckId: string;
  sessionId: string;
  mode: string;
  inputFingerprint: string | null;
  payload: unknown;
  idempotencyKey: string | null;
  status: OutboxStatus;
  attempts: number;
  nextAttemptAt: Date;
  deliveredAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

const COLUMNS = `
  callback_id AS "callbackId",
  commercial_check_id AS "commercialCheckId",
  session_id AS "sessionId",
  mode,
  input_fingerprint AS "inputFingerprint",
  payload,
  idempotency_key AS "idempotencyKey",
  status,
  attempts,
  next_attempt_at AS "nextAttemptAt",
  delivered_at AS "deliveredAt",
  created_at AS "createdAt",
  updated_at AS "updatedAt"
`;

export interface EnqueueCallbackInput {
  readonly commercialCheckId: string;
  readonly sessionId: string;
  readonly mode: PrecheckMode;
  readonly inputFingerprint?: string | null;
  readonly payload: Record<string, unknown>;
  /**
   * Determinística a partir de `commercialCheckId` (TASK-022, AC3): un
   * worker reiniciado que reprocesa el mismo job nunca duplica el callback
   * — el segundo INSERT es un no-op vía `ON CONFLICT ... DO NOTHING`.
   */
  readonly idempotencyKey: string;
}

export type EnqueueCallbackOutcome =
  | { outcome: 'inserted'; row: EvaluationCallbackRow }
  | { outcome: 'already_exists' };

/**
 * Outbox durable de callbacks de resultado de evaluación hacia SIMPLIFICA
 * (TASK-022, migración 20260719000600). Este repositorio SOLO crea el
 * registro — la entrega HTTP, reintento y dead-letter es TASK-023.
 */
@Injectable()
export class SimplificaEvaluationCallbackRepository {
  constructor(private readonly prisma: PrismaService) {}

  async enqueueCallback(
    input: EnqueueCallbackInput,
  ): Promise<EnqueueCallbackOutcome> {
    const rows = await this.prisma.$queryRawUnsafe<EvaluationCallbackRow[]>(
      `
      INSERT INTO simplifica_evaluation_callbacks (
        commercial_check_id, session_id, mode, input_fingerprint,
        payload, idempotency_key
      ) VALUES (
        $1::uuid, $2, $3, $4, $5::jsonb, $6
      )
      ON CONFLICT (idempotency_key) DO NOTHING
      RETURNING ${COLUMNS}
      `,
      input.commercialCheckId,
      input.sessionId,
      input.mode,
      input.inputFingerprint ?? null,
      JSON.stringify(input.payload ?? {}),
      input.idempotencyKey,
    );
    if (rows[0]) {
      return { outcome: 'inserted', row: rows[0] };
    }
    return { outcome: 'already_exists' };
  }

  /**
   * TASK-024 (reconciliador, Camino B): filas todavía accionables
   * (`pending`/`failed`) cuyo `next_attempt_at` ya venció — servido por el
   * índice parcial `simplifica_evaluation_callbacks_next_attempt_idx`
   * (migración 20260719000600). Es el único driver periódico que existe hoy
   * para convertir un callback en evento de dominio (TASK-023 solo define
   * la guarda de validación, `SimplificaLateResultGuardService`, no un
   * consumidor que la dispare).
   */
  async findDueCallbacks(
    now: Date,
    limit = 50,
  ): Promise<EvaluationCallbackRow[]> {
    return this.prisma.$queryRawUnsafe<EvaluationCallbackRow[]>(
      `
      SELECT ${COLUMNS} FROM simplifica_evaluation_callbacks
      WHERE status IN ('pending', 'failed')
        AND next_attempt_at <= $1
      ORDER BY next_attempt_at ASC
      LIMIT $2
      `,
      now,
      limit,
    );
  }

  /**
   * TASK-024: registra un intento de entrega fallido (excepción inesperada
   * de `handleCallback`, no un descarte de negocio — eso ya lo cubre
   * `markDiscarded`). Llamado desde `SimplificaCallbackRetryService`, que
   * agenda el siguiente intento como job de BullMQ con el `next_attempt_at`
   * calculado acá — nunca desde un barrido periódico. Tras `maxAttempts`
   * pasa a `dead_letter` — deja de reintentarse, igual que un descarte de
   * negocio, pero auditable como falla técnica agotada, no como resultado
   * tardío inválido.
   */
  async recordDeliveryFailure(
    callbackId: string,
    options: {
      baseBackoffMs: number;
      maxBackoffMs: number;
      maxAttempts: number;
    },
  ): Promise<EvaluationCallbackRow | null> {
    const rows = await this.prisma.$queryRawUnsafe<EvaluationCallbackRow[]>(
      `
      UPDATE simplifica_evaluation_callbacks SET
        attempts = attempts + 1,
        status = CASE
          WHEN attempts + 1 >= $4 THEN 'dead_letter'
          ELSE 'failed'
        END,
        next_attempt_at = now() + (LEAST($2 * POWER(2, attempts), $3) || ' milliseconds')::interval,
        updated_at = now()
      WHERE callback_id = $1::uuid
        AND status NOT IN ('delivered', 'dead_letter')
      RETURNING ${COLUMNS}
      `,
      callbackId,
      options.baseBackoffMs,
      options.maxBackoffMs,
      options.maxAttempts,
    );
    return rows[0] ?? null;
  }

  /** Lectura directa por evaluación — utilidad para tests/diagnóstico. */
  async findByCommercialCheckId(
    commercialCheckId: string,
  ): Promise<EvaluationCallbackRow | null> {
    const rows = await this.prisma.$queryRawUnsafe<EvaluationCallbackRow[]>(
      `SELECT ${COLUMNS} FROM simplifica_evaluation_callbacks WHERE commercial_check_id = $1::uuid`,
      commercialCheckId,
    );
    return rows[0] ?? null;
  }

  /**
   * TASK-023: las 6 validaciones de la sección 9.4 pasaron Y `SIMPLIFICA`
   * ya confirmó 2xx — este método solo se llama después de una entrega HTTP
   * genuinamente exitosa (único call site: `late-result-guard.service.ts`,
   * justo después de `webhookPublisher.publishEvaluationResult`). Por eso
   * el guard es `status != 'delivered'` (no `NOT IN ('delivered',
   * 'dead_letter')`): permite corregir una fila que una entrega tardía
   * DESCARTADA haya marcado `dead_letter` de forma prematura (condición de
   * carrera confirmada en vivo 2026-07-28, migración 20260728030000) — si
   * llegamos hasta acá, la entrega SÍ ocurrió, así que `delivered` es la
   * verdad que debe prevalecer sobre cualquier `dead_letter` previo. Sigue
   * siendo un no-op si ya estaba `delivered` (reproceso idempotente).
   */
  async markDelivered(
    callbackId: string,
  ): Promise<EvaluationCallbackRow | null> {
    const rows = await this.prisma.$queryRawUnsafe<EvaluationCallbackRow[]>(
      `
      UPDATE simplifica_evaluation_callbacks SET
        status = 'delivered',
        delivered_at = now(),
        updated_at = now()
      WHERE callback_id = $1::uuid
        AND status != 'delivered'
      RETURNING ${COLUMNS}
      `,
      callbackId,
    );
    return rows[0] ?? null;
  }

  /**
   * TASK-023: al menos una de las 6 validaciones de la sección 9.4 falló
   * (resultado tardío/superseded/duplicado/etc.) — el callback se descarta
   * SIN aplicarse al flujo. Reutiliza `'dead_letter'` del vocabulario de 5
   * estados (`OUTBOX_STATUSES`) como estado terminal de "descartado, nunca
   * reintentable" — deliberadamente distinto de `'failed'`, que en este
   * outbox representa una falla técnica de entrega sí reintentable (ver
   * `simplifica_evaluation_callbacks_next_attempt_idx`, que solo cubre
   * `pending`/`failed`). El motivo auditable (`reason`) NO vive en esta
   * fila — se registra en `simplifica_processed_events`
   * (`SimplificaProcessedEventRepository`), que es la fuente de auditoría
   * de resultados tardíos (sección 9.4: "se ignora y audita").
   */
  async markDiscarded(
    callbackId: string,
  ): Promise<EvaluationCallbackRow | null> {
    const rows = await this.prisma.$queryRawUnsafe<EvaluationCallbackRow[]>(
      `
      UPDATE simplifica_evaluation_callbacks SET
        status = 'dead_letter',
        updated_at = now()
      WHERE callback_id = $1::uuid
        AND status NOT IN ('delivered', 'dead_letter')
      RETURNING ${COLUMNS}
      `,
      callbackId,
    );
    return rows[0] ?? null;
  }
}
