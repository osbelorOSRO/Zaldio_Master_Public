import { Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { PrismaService } from '../../database/prisma/prisma.service';
import { PrecheckMode } from '../precheck/precheck.types';
import {
  BusinessOutcome,
  EvaluationStatus,
} from '../constants/evaluation.constants';

export type CommercialCheckRow = {
  commercialCheckId: string;
  sessionId: string;
  checkType: 'rut' | 'lineas';
  subject: unknown;
  precheckJobId: string | null;
  status: string | null;
  stageActual: string;
  nuevoStage: string | null;
  result: unknown;
  flowId: string | null;
  mode: PrecheckMode | null;
  inputFingerprint: string | null;
  attempt: number;
  createdRevision: number | bigint | null;
  replacedBy: string | null;
  evaluationStatus: EvaluationStatus | null;
  businessOutcome: string | null;
  createdAt: Date;
  updatedAt: Date;
  completedAt: Date | null;
};

const COLUMNS = `
  commercial_check_id AS "commercialCheckId",
  session_id AS "sessionId",
  check_type AS "checkType",
  subject,
  precheck_job_id AS "precheckJobId",
  status,
  stage_actual AS "stageActual",
  nuevo_stage AS "nuevoStage",
  result,
  flow_id AS "flowId",
  mode,
  input_fingerprint AS "inputFingerprint",
  attempt,
  created_revision AS "createdRevision",
  replaced_by AS "replacedBy",
  evaluation_status AS "evaluationStatus",
  business_outcome AS "businessOutcome",
  created_at AS "createdAt",
  updated_at AS "updatedAt",
  completed_at AS "completedAt"
`;

/**
 * Debe coincidir exactamente con `LIVE_EVALUATION_STATUSES` (constants) y
 * con el WHERE de `commercial_checks_live_fingerprint_uq` (migración
 * 20260719000500). Repetido acá como literal SQL porque `$queryRawUnsafe`
 * no puede parametrizar una lista IN de forma portable.
 */
const LIVE_STATES_SQL = `('requested', 'queued', 'processing', 'completed')`;

/**
 * Debe coincidir exactamente con `TERMINAL_EVALUATION_STATUSES` (constants).
 * Guarda de idempotencia (TASK-022/AC3) para todas las transiciones
 * terminales del worker de polling: una vez alcanzado uno de estos estados,
 * ninguna escritura posterior lo pisa.
 */
const TERMINAL_STATES_SQL = `('completed', 'failed', 'timed_out', 'cancelled', 'superseded')`;

export type CreateEvaluationInput = {
  sessionId: string;
  flowId: string;
  mode: PrecheckMode;
  checkType: 'rut' | 'lineas';
  subject: Record<string, unknown>;
  stageActual: string;
  inputFingerprint: string;
};

export type CreateEvaluationOutcome =
  | { outcome: 'created'; row: CommercialCheckRow }
  | { outcome: 'reused'; row: CommercialCheckRow }
  | { outcome: 'checkpoint_not_found' };

@Injectable()
export class SimplificaCommercialCheckRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Evaluación vigente para un subject (sección 9.3.1: "vigente compatible"). */
  async findLiveBySubject(
    sessionId: string,
    mode: PrecheckMode,
  ): Promise<CommercialCheckRow | null> {
    const rows = await this.prisma.$queryRawUnsafe<CommercialCheckRow[]>(
      `
      SELECT ${COLUMNS} FROM commercial_checks
      WHERE session_id = $1
        AND mode = $2
        AND evaluation_status IN ${LIVE_STATES_SQL}
        AND replaced_by IS NULL
      ORDER BY created_at DESC
      LIMIT 1
      `,
      sessionId,
      mode,
    );
    return rows[0] ?? null;
  }

  /**
   * Sección 9.3.1 / AC1 (TASK-021): crea (o reutiliza) la evaluación vigente
   * para un subject+mode dado. Una única transacción SQL:
   *
   * 1. Bloquea (`FOR UPDATE`) el checkpoint y la evaluación vigente actual
   *    (si existe) para el subject.
   * 2. Mismo fingerprint que la vigente -> reutiliza, no inserta (AC1: "job
   *    duplicado no crea dos evaluaciones vigentes").
   * 3. Fingerprint distinto (corrección) -> marca la vigente `superseded`
   *    con `replaced_by` apuntando a la nueva, e inserta la nueva fila.
   * 4. El índice único parcial `commercial_checks_live_fingerprint_uq` es la
   *    última línea de defensa ante una carrera concurrente con el mismo
   *    fingerprint: si la inserción pierde la carrera (`ON CONFLICT ...
   *    DO NOTHING`), se recupera la fila vigente ya creada por el ganador en
   *    vez de lanzar.
   * 5. Sincroniza `simplifica_checkpoints.active_evaluation_id` con el
   *    resultado final, dentro de la misma transacción.
   *
   * Sin IO externo — precheck-service se llama DESPUÉS de que esta
   * transacción confirma (AC2: fila primero, IO externo después).
   */
  async createEvaluation(
    input: CreateEvaluationInput,
  ): Promise<CreateEvaluationOutcome> {
    return this.prisma.$transaction(async (tx) => {
      const checkpointRows = await tx.$queryRawUnsafe<
        Array<{ revision: number | bigint }>
      >(
        `SELECT revision FROM simplifica_checkpoints WHERE session_id = $1 LIMIT 1 FOR UPDATE`,
        input.sessionId,
      );
      const checkpointRevision = checkpointRows[0]?.revision ?? null;
      if (checkpointRevision === null) {
        return { outcome: 'checkpoint_not_found' };
      }

      const currentRows = await tx.$queryRawUnsafe<CommercialCheckRow[]>(
        `
        SELECT ${COLUMNS} FROM commercial_checks
        WHERE session_id = $1
          AND mode = $2
          AND evaluation_status IN ${LIVE_STATES_SQL}
          AND replaced_by IS NULL
        ORDER BY created_at DESC
        LIMIT 1
        FOR UPDATE
        `,
        input.sessionId,
        input.mode,
      );
      const current = currentRows[0] ?? null;

      if (current && current.inputFingerprint === input.inputFingerprint) {
        await this.syncCheckpointActiveEvaluation(
          tx,
          input.sessionId,
          current.commercialCheckId,
        );
        return { outcome: 'reused', row: current };
      }

      const newId = randomUUID();

      if (current) {
        await tx.$executeRawUnsafe(
          `
          UPDATE commercial_checks SET
            evaluation_status = 'superseded',
            replaced_by = $2::uuid,
            updated_at = now()
          WHERE commercial_check_id = $1::uuid
          `,
          current.commercialCheckId,
          newId,
        );
      }

      const inserted = await tx.$queryRawUnsafe<CommercialCheckRow[]>(
        `
        INSERT INTO commercial_checks (
          commercial_check_id, session_id, check_type, subject, stage_actual,
          flow_id, mode, input_fingerprint, attempt, created_revision,
          evaluation_status
        ) VALUES (
          $1::uuid, $2, $3, $4::jsonb, $5, $6, $7, $8, $9, $10, 'requested'
        )
        ON CONFLICT (input_fingerprint)
        WHERE (
          input_fingerprint IS NOT NULL
          AND evaluation_status IN ${LIVE_STATES_SQL}
          AND replaced_by IS NULL
        )
        DO NOTHING
        RETURNING ${COLUMNS}
        `,
        newId,
        input.sessionId,
        input.checkType,
        JSON.stringify(input.subject),
        input.stageActual,
        input.flowId,
        input.mode,
        input.inputFingerprint,
        current ? Number(current.attempt) + 1 : 1,
        checkpointRevision,
      );

      if (inserted[0]) {
        await this.syncCheckpointActiveEvaluation(
          tx,
          input.sessionId,
          inserted[0].commercialCheckId,
        );
        return { outcome: 'created', row: inserted[0] };
      }

      // Perdimos la carrera contra otra inserción concurrente con el mismo
      // fingerprint (AC1): recuperamos la fila vigente en vez de duplicar,
      // en vez de lanzar.
      const raceRows = await tx.$queryRawUnsafe<CommercialCheckRow[]>(
        `
        SELECT ${COLUMNS} FROM commercial_checks
        WHERE input_fingerprint = $1
          AND evaluation_status IN ${LIVE_STATES_SQL}
          AND replaced_by IS NULL
        LIMIT 1
        `,
        input.inputFingerprint,
      );
      if (!raceRows[0]) {
        throw new Error(
          `commercial_checks: conflicto de input_fingerprint sin fila vigente recuperable (fingerprint=${input.inputFingerprint})`,
        );
      }
      await this.syncCheckpointActiveEvaluation(
        tx,
        input.sessionId,
        raceRows[0].commercialCheckId,
      );
      return { outcome: 'reused', row: raceRows[0] };
    });
  }

  /**
   * Persiste el `jobId` devuelto por `POST /validate` de precheck-service
   * (paso 5 de TASK-021) y avanza `evaluation_status` a `queued`. Se llama
   * DESPUÉS de que `createEvaluation` ya confirmó (AC2).
   */
  async persistJobId(
    commercialCheckId: string,
    jobId: string,
  ): Promise<CommercialCheckRow | null> {
    const rows = await this.prisma.$queryRawUnsafe<CommercialCheckRow[]>(
      `
      UPDATE commercial_checks SET
        precheck_job_id = $2,
        status = 'queued',
        evaluation_status = 'queued',
        updated_at = now()
      WHERE commercial_check_id = $1::uuid
      RETURNING ${COLUMNS}
      `,
      commercialCheckId,
      jobId,
    );
    return rows[0] ?? null;
  }

  /** Lectura simple por PK — usada por el worker de polling (TASK-022) al inicio de cada job. */
  async findById(
    commercialCheckId: string,
  ): Promise<CommercialCheckRow | null> {
    const rows = await this.prisma.$queryRawUnsafe<CommercialCheckRow[]>(
      `SELECT ${COLUMNS} FROM commercial_checks WHERE commercial_check_id = $1::uuid`,
      commercialCheckId,
    );
    return rows[0] ?? null;
  }

  /**
   * Lectura por precheck_job_id — usada por el receptor del push de
   * finalización de precheck-service (ADR_SIMPLIFICA_PRECHECK_ENTREGA_
   * EVENT_DRIVEN_2026-07-28): precheck solo conoce su propio jobId, nunca el
   * commercialCheckId interno de backend. `mode` desambigua (mismo jobId no
   * se reutiliza entre checkTypes, pero un mismo RUT puede tener checks
   * concurrentes de distinto mode con jobIds distintos igual).
   */
  async findByPrecheckJobId(
    precheckJobId: string,
  ): Promise<CommercialCheckRow | null> {
    const rows = await this.prisma.$queryRawUnsafe<CommercialCheckRow[]>(
      `SELECT ${COLUMNS} FROM commercial_checks WHERE precheck_job_id = $1 ORDER BY created_at DESC LIMIT 1`,
      precheckJobId,
    );
    return rows[0] ?? null;
  }

  /**
   * TASK-022 (AC1): refleja en la fila el estado no-terminal reportado por
   * `GET /status` (queued|processing). Guardado por `evaluation_status NOT
   * IN` el conjunto terminal: si la fila ya transicionó (p.ej. una
   * ejecución concurrente la completó primero), esta escritura es un no-op.
   */
  async markProcessing(
    commercialCheckId: string,
    precheckStatus: 'queued' | 'processing',
  ): Promise<CommercialCheckRow | null> {
    const rows = await this.prisma.$queryRawUnsafe<CommercialCheckRow[]>(
      `
      UPDATE commercial_checks SET
        evaluation_status = $2,
        status = $2,
        updated_at = now()
      WHERE commercial_check_id = $1::uuid
        AND evaluation_status NOT IN ${TERMINAL_STATES_SQL}
      RETURNING ${COLUMNS}
      `,
      commercialCheckId,
      precheckStatus,
    );
    return rows[0] ?? null;
  }

  /**
   * TASK-022 (AC4): `queue_position` es opcional e informativo — se guarda
   * en `result.queuePosition` a lo sumo UNA vez (primera vez que precheck lo
   * informa), guardado con `result -> 'queuePosition' IS NULL` en el WHERE.
   * Reintentos posteriores del mismo poll (o de un poll siguiente) con
   * `queuePosition` presente ya no vuelven a escribir — mantiene el patrón
   * "at most one update" liviano pedido por el diseño (sección 10.2: el
   * primer mensaje NUNCA depende de esto).
   */
  async recordQueuePosition(
    commercialCheckId: string,
    queuePosition: number,
  ): Promise<CommercialCheckRow | null> {
    const rows = await this.prisma.$queryRawUnsafe<CommercialCheckRow[]>(
      `
      UPDATE commercial_checks SET
        result = jsonb_set(
          COALESCE(result, '{}'::jsonb), '{queuePosition}', to_jsonb($2::int), true
        ),
        updated_at = now()
      WHERE commercial_check_id = $1::uuid
        AND evaluation_status NOT IN ${TERMINAL_STATES_SQL}
        AND (result IS NULL OR NOT (result ? 'queuePosition'))
      RETURNING ${COLUMNS}
      `,
      commercialCheckId,
      queuePosition,
    );
    return rows[0] ?? null;
  }

  /**
   * TASK-022 (AC1/AC3): transición terminal exitosa — persiste la decisión
   * cruda de precheck-service en `result` y el `business_outcome` derivado
   * conservadoramente (nunca fabricado — sección "business_outcome
   * derivation"). Idempotente vía el mismo guard `NOT IN` terminal: un
   * reproceso post-terminal devuelve `null` en vez de reescribir la fila.
   */
  async completeWithDecision(
    commercialCheckId: string,
    input: { result: unknown; businessOutcome: BusinessOutcome | null },
  ): Promise<CommercialCheckRow | null> {
    const rows = await this.prisma.$queryRawUnsafe<CommercialCheckRow[]>(
      `
      UPDATE commercial_checks SET
        evaluation_status = 'completed',
        status = 'completed',
        business_outcome = $3,
        result = $2::jsonb,
        completed_at = now(),
        updated_at = now()
      WHERE commercial_check_id = $1::uuid
        AND evaluation_status NOT IN ${TERMINAL_STATES_SQL}
      RETURNING ${COLUMNS}
      `,
      commercialCheckId,
      JSON.stringify(input.result),
      input.businessOutcome,
    );
    return rows[0] ?? null;
  }

  /**
   * TASK-022 (AC2): deadline/max-attempts excedido, o `GET /status` devolvió
   * `timeout` — outcome TÉCNICO, nunca comercial: `business_outcome` queda
   * explícitamente NULL. Mismo guard de idempotencia que las demás
   * transiciones terminales.
   */
  async markTimedOut(
    commercialCheckId: string,
  ): Promise<CommercialCheckRow | null> {
    const rows = await this.prisma.$queryRawUnsafe<CommercialCheckRow[]>(
      `
      UPDATE commercial_checks SET
        evaluation_status = 'timed_out',
        status = 'timeout',
        business_outcome = NULL,
        completed_at = now(),
        updated_at = now()
      WHERE commercial_check_id = $1::uuid
        AND evaluation_status NOT IN ${TERMINAL_STATES_SQL}
      RETURNING ${COLUMNS}
      `,
      commercialCheckId,
    );
    return rows[0] ?? null;
  }

  /**
   * TASK-022 (AC2): `GET /status` devolvió `error` — outcome TÉCNICO
   * (precheck-service no pudo completar el job), nunca comercial:
   * `business_outcome` queda explícitamente NULL.
   */
  async markFailed(
    commercialCheckId: string,
  ): Promise<CommercialCheckRow | null> {
    const rows = await this.prisma.$queryRawUnsafe<CommercialCheckRow[]>(
      `
      UPDATE commercial_checks SET
        evaluation_status = 'failed',
        status = 'error',
        business_outcome = NULL,
        completed_at = now(),
        updated_at = now()
      WHERE commercial_check_id = $1::uuid
        AND evaluation_status NOT IN ${TERMINAL_STATES_SQL}
      RETURNING ${COLUMNS}
      `,
      commercialCheckId,
    );
    return rows[0] ?? null;
  }

  /**
   * TASK-024 (reconciliador, sección 4.3.5): filas activas
   * (`requested`/`queued`/`processing`) sin actualización reciente — misma
   * predicado confirmado en TASK-022, servido por el índice
   * `commercial_checks_evaluation_status_updated_idx` (migración
   * 20260719000500). Camino A: workers interrumpidos y evaluaciones
   * "requested" que nunca llegaron a `/validate` (AC2 de TASK-021).
   */
  async findStaleActiveEvaluations(
    olderThan: Date,
    limit = 50,
  ): Promise<CommercialCheckRow[]> {
    return this.prisma.$queryRawUnsafe<CommercialCheckRow[]>(
      `
      SELECT ${COLUMNS} FROM commercial_checks
      WHERE evaluation_status IN ('requested', 'queued', 'processing')
        AND updated_at < $1
      ORDER BY updated_at ASC
      LIMIT $2
      `,
      olderThan,
      limit,
    );
  }

  /**
   * `input_gated = true` (corrección 2026-08-01, ver
   * SimplificaEvaluationCompletionService.ensureCallback para el lado que
   * lo libera): mientras haya una evaluación vigente, ningún mensaje
   * entrante de este hilo se delega a SIMPLIFICA (DelegationGateService) —
   * evita que un commit de un mensaje que llega mientras se espera termine
   * pisando `active_evaluation_id` (bug de serialización encontrado en
   * vivo). Seguro fijarlo en las 3 llamadas (reused/created/race-recovered):
   * las tres significan "esta evaluación sigue vigente ahora mismo".
   */
  private async syncCheckpointActiveEvaluation(
    tx: {
      $executeRawUnsafe: (sql: string, ...args: unknown[]) => Promise<unknown>;
    },
    sessionId: string,
    commercialCheckId: string,
  ): Promise<void> {
    await tx.$executeRawUnsafe(
      `
      UPDATE simplifica_checkpoints SET
        active_evaluation_id = $2::uuid,
        input_gated = true,
        updated_at = now()
      WHERE session_id = $1
      `,
      sessionId,
      commercialCheckId,
    );
  }
}
