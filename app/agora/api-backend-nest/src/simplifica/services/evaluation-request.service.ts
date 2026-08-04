import { Injectable, Logger } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { Q_SIMPLIFICA_RECONCILE } from '../../queues/queues.constants';
import {
  SIMPLIFICA_EVALUATION_RETRY_JOB_NAME,
  EVALUATION_RETRY_JOB_OPTS,
  SIMPLIFICA_EVALUATION_DEADLINE_JOB_NAME,
  EVALUATION_DEADLINE_BASE_DELAY_MS,
} from '../constants/reconcile.constants';
import { SimplificaDomainException } from '../errors/simplifica-domain.exception';
import { SimplificaCommercialCheckRepository } from '../repositories/commercial-check.repository';
import { PrecheckClientService } from '../precheck/precheck-client.gateway';
import { PrecheckTechnicalError } from '../precheck/precheck.errors';
import {
  PrecheckLine,
  PrecheckMode,
  PrecheckValidateRequest,
} from '../precheck/precheck.types';
import { computeEvaluationFingerprint } from './evaluation-fingerprint.util';
import {
  EvaluationStatus,
  EVALUATION_GATE_MESSAGE_TEXT,
} from '../constants/evaluation.constants';
import { CommercialCheckRow } from '../repositories/commercial-check.repository';
import { MetaInboxService } from '../../meta-inbox/meta-inbox.service';

/** Payload del job de reintento por evento en `Q_SIMPLIFICA_RECONCILE`. */
export interface SimplificaEvaluationRetryJobData {
  readonly commercialCheckId: string;
}

/**
 * Payload del job de deadline (ver reconcile.constants.ts). `attempt` es 1
 * en el agendado inicial y 2 en la única extensión posible — al procesar un
 * job con `attempt: 2` que siga sin resolverse, se cierra sí o sí, nunca se
 * vuelve a extender.
 */
export interface SimplificaEvaluationDeadlineJobData {
  readonly commercialCheckId: string;
  readonly attempt: 1 | 2;
}

export interface RequestEvaluationInput {
  readonly sessionId: string;
  readonly flowId: string;
  readonly mode: PrecheckMode;
  readonly rut: string;
  /** Requerido para `portabilidad`/`salto_rut_linea`; ignorado para el resto. */
  readonly lines?: readonly PrecheckLine[];
  /**
   * En `habilitacion`: cantidad de líneas nuevas para crédito vs cantidad.
   * En `portabilidad`: cantidad declarada por el cliente (slot
   * `cantidad_lineas`); Precheck la usa solo en monoLine para el umbral de
   * tolerancia de deuda de compañía donante, cuando difiere de la cantidad
   * de líneas realmente evaluadas.
   */
  readonly lineCount?: number;
}

export interface RequestEvaluationResult {
  readonly commercialCheckId: string;
  readonly evaluationStatus: EvaluationStatus;
  /** true si se reutilizó una evaluación vigente en vez de crear una nueva (AC1). */
  readonly reused: boolean;
  readonly jobId: string | null;
}

/**
 * Mapeo de `mode` (SIMPLIFICA, 4 valores) al `check_type` legacy de
 * `commercial_checks` (2 valores, NOT NULL — sección "commercial_checks
 * table" de TASK-021). Los modes con `lines` poblado (portabilidad,
 * salto_rut_linea) corresponden a 'lineas'; los que evalúan solo el RUT
 * (habilitacion, salto_rut) corresponden a 'rut'.
 */
const CHECK_TYPE_BY_MODE: Record<PrecheckMode, 'rut' | 'lineas'> = {
  habilitacion: 'rut',
  salto_rut: 'rut',
  portabilidad: 'lineas',
  salto_rut_linea: 'lineas',
};

/**
 * Orquestación de la acción `REQUEST_EVALUATION` (diseño técnico SIMPLIFICA
 * v3, secciones 8.3/9/9.3.1/10; entrega rediseñada por
 * ADR_SIMPLIFICA_PRECHECK_ENTREGA_EVENT_DRIVEN_2026-07-28 — cero polling).
 * Orden exacto:
 *
 * 1. Valida que no exista ya una evaluación vigente compatible (mismo
 *    subject) para el sessionId.
 * 2. Calcula el fingerprint (valores ya normalizados, nunca crudos).
 * 3. Crea la fila `commercial_checks` (o reutiliza/supersede, sección
 *    9.3.1) — comprometida en BD antes de cualquier IO externo. En el mismo
 *    commit, `input_gated=true` sobre el checkpoint (corrección 2026-08-01,
 *    ver `SimplificaCommercialCheckRepository.syncCheckpointActiveEvaluation`):
 *    transversal a los 4 trámites — mientras el gate esté activo,
 *    `DelegationGateService` no delega ningún mensaje entrante de este hilo
 *    a SIMPLIFICA, evitando que un commit de un mensaje que llega mientras
 *    se espera pise `active_evaluation_id` (bug encontrado en vivo). Solo
 *    en el outcome `created` (nunca `reused`), avisa una vez al cliente
 *    ("vamos a evaluar tus datos...", bypass de SIMPLIFICA — mismo
 *    mecanismo que el saludo de bienvenida).
 * 4. Crea el job en precheck-service (`POST /validate`, cliente TASK-020).
 *    Una falla técnica agenda su propio reintento por evento (job de BullMQ
 *    con backoff) en vez de esperar un barrido periódico.
 * 5. Persiste el `jobId` devuelto sobre la fila.
 * 6. Agenda el deadline defensivo por evento (`scheduleEvaluationDeadline`,
 *    reconcile.constants.ts, corrección 2026-07-31): precheck-service empuja
 *    la finalización del job directamente a `PrecheckWebhookController`
 *    cuando termina — backend no sondea nada para el camino feliz — pero si
 *    el proceso de precheck-service muere por completo antes de avisar
 *    (ni push, ni siquiera su propio watchdog interno llega a correr), este
 *    job agendado es lo único que eventualmente cierra la evaluación. No es
 *    un timer recurrente: un job por evaluación, dispara como máximo dos
 *    veces (ver `SimplificaEvaluationReconcileProcessor.processEvaluationDeadline`).
 */
@Injectable()
export class SimplificaEvaluationRequestService {
  private readonly logger = new Logger(SimplificaEvaluationRequestService.name);

  constructor(
    private readonly repo: SimplificaCommercialCheckRepository,
    private readonly precheckClient: PrecheckClientService,
    private readonly metaInbox: MetaInboxService,
    @InjectQueue(Q_SIMPLIFICA_RECONCILE)
    private readonly recoveryQueue: Queue,
  ) {}

  async requestEvaluation(
    input: RequestEvaluationInput,
  ): Promise<RequestEvaluationResult> {
    const lines = input.lines ?? [];
    this.validateLinesForMode(input.mode, lines);

    // Pasos 1+2: el fingerprint se calcula sobre el valor ya normalizado
    // (sección 9.3.1) — el llamador es responsable de normalizar RUT/líneas
    // antes de invocar esta acción (mismo contrato que simplifica_slots).
    const fingerprint = computeEvaluationFingerprint({
      sessionId: input.sessionId,
      flowId: input.flowId,
      rut: input.rut,
      lines: lines.map((line) => line.number),
      mode: input.mode,
      lineCount:
        input.mode === 'habilitacion' || input.mode === 'portabilidad'
          ? (input.lineCount ?? null)
          : null,
    });

    // Paso 3: crea o reutiliza la fila, comprometida en BD antes de tocar
    // precheck-service (AC2: fila primero, IO externo después).
    const outcome = await this.repo.createEvaluation({
      sessionId: input.sessionId,
      flowId: input.flowId,
      mode: input.mode,
      checkType: CHECK_TYPE_BY_MODE[input.mode],
      subject: {
        rut: input.rut,
        lines,
        lineCount:
          input.mode === 'habilitacion' || input.mode === 'portabilidad'
            ? input.lineCount
            : undefined,
      },
      stageActual: input.flowId,
      inputFingerprint: fingerprint,
    });

    if (outcome.outcome === 'checkpoint_not_found') {
      throw new SimplificaDomainException(
        'NOT_FOUND',
        'Checkpoint no encontrado para el sessionId dado',
        { sessionId: input.sessionId },
      );
    }

    if (outcome.outcome === 'reused') {
      // AC1: ya hay una evaluación vigente con el mismo fingerprint — no se
      // crea un job nuevo ni se encola nada de nuevo, se devuelve tal cual.
      return {
        commercialCheckId: outcome.row.commercialCheckId,
        evaluationStatus: (outcome.row.evaluationStatus ??
          'requested') as EvaluationStatus,
        reused: true,
        jobId: outcome.row.precheckJobId,
      };
    }

    const row = outcome.row;

    // Gate de entrada (corrección 2026-08-01): el propio createEvaluation ya
    // activó input_gated=true sobre el checkpoint (mismo commit que fijó
    // active_evaluation_id) — acá solo falta el aviso al cliente, una única
    // vez por evaluación genuinamente nueva (nunca en 'reused', ver el
    // return de arriba). Best-effort: si el envío falla, no aborta la
    // evaluación — el gate ya quedó activo igual, y el cliente simplemente
    // no recibe el aviso de "estamos evaluando" (peor UX, no una falla
    // funcional).
    try {
      await this.metaInbox.sendSystemText({
        sessionId: input.sessionId,
        text: EVALUATION_GATE_MESSAGE_TEXT,
      });
    } catch (error) {
      this.logger.warn(
        `no se pudo enviar el aviso de gate de entrada sessionId=${input.sessionId}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }

    // Paso 4: crea el job en precheck-service. Una falla técnica
    // (`PrecheckTechnicalError`) agenda un reintento por evento — el propio
    // fallo dispara su próximo intento con backoff, nunca un barrido
    // periódico — y luego se propaga igual al llamador (sección 8.5: quien
    // pidió la evaluación también puede reintentar la acción). La fila queda
    // en `evaluation_status = 'requested'`, sin `precheck_job_id`, hasta que
    // el reintento agendado o un nuevo intento del llamador la resuelvan.
    let validateResult;
    try {
      validateResult = await this.precheckClient.validate(
        this.buildValidateRequest(input, lines),
      );
    } catch (error) {
      if (error instanceof PrecheckTechnicalError) {
        await this.scheduleEvaluationRetry(row.commercialCheckId);
      }
      throw error;
    }
    this.logger.debug(
      `validateResult type=${typeof validateResult} preview=${
        validateResult
          ? JSON.stringify(validateResult).slice(0, 200)
          : 'undefined'
      }`,
    );
    const jobId = validateResult.jobId;

    // Paso 5: persiste el jobId. precheck-service empuja la finalización
    // cuando termine — pero además se agenda el deadline defensivo (ver
    // scheduleEvaluationDeadline) para el caso que ningún push cubre: el
    // proceso de precheck-service muere por completo antes de avisar nada.
    await this.repo.persistJobId(row.commercialCheckId, jobId);
    await this.scheduleEvaluationDeadline(row.commercialCheckId);

    return {
      commercialCheckId: row.commercialCheckId,
      evaluationStatus: 'queued',
      reused: false,
      jobId,
    };
  }

  /**
   * Agenda el chequeo de deadline defensivo (reconcile.constants.ts) para
   * una evaluación que recién obtuvo un `precheckJobId` real. jobId estable
   * `deadline:<commercialCheckId>:1` — de-duplica un doble agendado para la
   * misma fila (mismo criterio que `scheduleEvaluationRetry`). La única
   * extensión posible (ver `processEvaluationDeadline`) usa su propio jobId
   * `:2`, agendada por el processor, no acá.
   */
  private async scheduleEvaluationDeadline(
    commercialCheckId: string,
  ): Promise<void> {
    const jobData: SimplificaEvaluationDeadlineJobData = {
      commercialCheckId,
      attempt: 1,
    };
    await this.recoveryQueue.add(
      SIMPLIFICA_EVALUATION_DEADLINE_JOB_NAME,
      jobData,
      {
        delay: EVALUATION_DEADLINE_BASE_DELAY_MS,
        jobId: `deadline:${commercialCheckId}:1`,
      },
    );
  }

  /**
   * Reintento por evento (reemplaza el Camino A del reconciliador
   * periódico, ADR_SIMPLIFICA_PRECHECK_ENTREGA_EVENT_DRIVEN_2026-07-28): el
   * propio fallo de `POST /validate` agenda su reintento — `jobId` de BullMQ
   * estable (`commercialCheckId`) de-duplica un doble agendado para la misma
   * fila. `SimplificaEvaluationReconcileProcessor` consume este job y llama
   * a `resumeRequestedEvaluation`; el backoff/máximo de intentos lo maneja
   * BullMQ nativamente (`EVALUATION_RETRY_JOB_OPTS`).
   */
  private async scheduleEvaluationRetry(
    commercialCheckId: string,
  ): Promise<void> {
    const jobData: SimplificaEvaluationRetryJobData = { commercialCheckId };
    await this.recoveryQueue.add(
      SIMPLIFICA_EVALUATION_RETRY_JOB_NAME,
      jobData,
      { ...EVALUATION_RETRY_JOB_OPTS, jobId: commercialCheckId },
    );
  }

  /**
   * Reintento (por evento agendado, ver `scheduleEvaluationRetry`, o por el
   * sweep único de arranque en `SimplificaEvaluationReconcileProcessor`)
   * para una fila que quedó en `evaluation_status='requested'` SIN
   * `precheck_job_id` — la llamada original a `POST /validate` falló
   * técnicamente o el proceso murió antes de persistir el jobId. Nunca
   * vuelve a crear la fila `commercial_checks` (ya existe, se pasa por
   * parámetro) — solo repite la creación del job en precheck-service.
   * precheck-service empuja la finalización cuando termine, pero igual se
   * agenda el deadline defensivo (ver `scheduleEvaluationDeadline`).
   */
  async resumeRequestedEvaluation(
    row: CommercialCheckRow,
  ): Promise<{ jobId: string }> {
    if (!row.mode) {
      throw new Error(
        `commercial_checks.mode nulo para commercialCheckId=${row.commercialCheckId}`,
      );
    }
    const subject = row.subject as {
      rut: string;
      lines?: PrecheckLine[];
      lineCount?: number;
    };
    const lines = subject.lines ?? [];

    const jobId = await this.precheckClient
      .validate(
        this.buildValidateRequest(
          {
            sessionId: row.sessionId,
            flowId: row.flowId ?? row.stageActual,
            mode: row.mode,
            rut: subject.rut,
            lines,
            lineCount: subject.lineCount,
          },
          lines,
        ),
      )
      .then((result) => result.jobId);

    await this.repo.persistJobId(row.commercialCheckId, jobId);
    await this.scheduleEvaluationDeadline(row.commercialCheckId);

    return { jobId };
  }

  private validateLinesForMode(
    mode: PrecheckMode,
    lines: readonly PrecheckLine[],
  ): void {
    if (mode === 'portabilidad' && lines.length === 0) {
      throw new SimplificaDomainException(
        'VALIDATION_ERROR',
        'mode "portabilidad" requiere al menos una línea',
        { mode },
      );
    }
    if (mode === 'salto_rut_linea' && lines.length !== 1) {
      throw new SimplificaDomainException(
        'VALIDATION_ERROR',
        'mode "salto_rut_linea" requiere exactamente una línea',
        { mode, linesCount: lines.length },
      );
    }
    if ((mode === 'habilitacion' || mode === 'salto_rut') && lines.length > 0) {
      throw new SimplificaDomainException(
        'VALIDATION_ERROR',
        `mode "${mode}" no admite líneas`,
        { mode },
      );
    }
  }

  private buildValidateRequest(
    input: RequestEvaluationInput,
    lines: readonly PrecheckLine[],
  ): PrecheckValidateRequest {
    switch (input.mode) {
      case 'habilitacion':
        return {
          sessionId: input.sessionId,
          rut: input.rut,
          mode: 'habilitacion',
          validationType: 'monoLine',
          ...(input.lineCount !== undefined
            ? { lineCount: input.lineCount }
            : {}),
        };
      case 'portabilidad':
        return {
          sessionId: input.sessionId,
          rut: input.rut,
          mode: 'portabilidad',
          validationType: lines.length > 1 ? 'multiLine' : 'monoLine',
          lines,
          ...(input.lineCount !== undefined
            ? { lineCount: input.lineCount }
            : {}),
        };
      case 'salto_rut':
        return {
          sessionId: input.sessionId,
          rut: input.rut,
          mode: 'salto_rut',
          validationType: 'saltoMovistar',
        };
      case 'salto_rut_linea':
        return {
          sessionId: input.sessionId,
          rut: input.rut,
          mode: 'salto_rut_linea',
          validationType: 'saltoMovistar',
          lines: [lines[0]],
        };
      default: {
        const exhaustive: never = input.mode;
        throw new SimplificaDomainException(
          'VALIDATION_ERROR',
          `mode desconocido: ${String(exhaustive)}`,
        );
      }
    }
  }
}
