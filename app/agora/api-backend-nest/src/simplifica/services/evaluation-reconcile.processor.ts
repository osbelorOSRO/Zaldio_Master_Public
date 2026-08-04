import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Job, Queue } from 'bullmq';
import { Q_SIMPLIFICA_RECONCILE } from '../../queues/queues.constants';
import { withJobSpan } from '../../shared/otel-bullmq';
import {
  SIMPLIFICA_EVALUATION_RETRY_JOB_NAME,
  SIMPLIFICA_CALLBACK_RETRY_JOB_NAME,
  SIMPLIFICA_EVALUATION_DEADLINE_JOB_NAME,
  DEFAULT_RECONCILE_STALE_MS,
  DEFAULT_RECONCILE_BATCH_LIMIT,
  EVALUATION_DEADLINE_PROCESSING_GRACE_MS,
  EVALUATION_DEADLINE_PER_TURN_MS,
  EVALUATION_DEADLINE_MAX_QUEUE_TURNS,
} from '../constants/reconcile.constants';
import { isTerminalEvaluationStatus } from '../constants/evaluation.constants';
import { SimplificaCommercialCheckRepository } from '../repositories/commercial-check.repository';
import { SimplificaEvaluationCallbackRepository } from '../repositories/evaluation-callback.repository';
import {
  SimplificaEvaluationRequestService,
  SimplificaEvaluationRetryJobData,
  SimplificaEvaluationDeadlineJobData,
} from './evaluation-request.service';
import {
  SimplificaCallbackRetryJobData,
  SimplificaCallbackRetryService,
} from './evaluation-callback-retry.service';
import { SimplificaLateResultGuardService } from './late-result-guard.service';
import { SimplificaEvaluationCompletionService } from './evaluation-completion.service';
import { PrecheckClientService } from '../precheck/precheck-client.gateway';

type RecoveryJobData =
  | SimplificaEvaluationRetryJobData
  | SimplificaCallbackRetryJobData
  | SimplificaEvaluationDeadlineJobData;

export interface SweepPathResult {
  readonly scanned: number;
  readonly recovered: number;
  readonly errors: number;
}

export interface StartupSweepResult {
  readonly evaluations: SweepPathResult;
  readonly callbacks: SweepPathResult;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * Recuperación de evaluaciones/callbacks (TASK-024, rediseñado por
 * ADR_SIMPLIFICA_PRECHECK_ENTREGA_EVENT_DRIVEN_2026-07-28 — cero polling,
 * cero barrido periódico; ver la discusión que llevó a este rediseño el
 * 2026-07-28: un timer recurrente sigue siendo "preguntar por las dudas",
 * no comunicación real por evento).
 *
 * Tres mecanismos, ninguno es un `upsertJobScheduler` repetible:
 *
 * - **Reintento por evento**: cada fallo agenda directamente su propio
 *   reintento — `evaluation-request.service.ts` cuando `POST /validate`
 *   falla, `evaluation-completion.service.ts`/`SimplificaCallbackRetryService`
 *   cuando la entrega de un callback falla. Este processor solo consume
 *   esos jobs (`processEvaluationRetry`/`processCallbackRetry`).
 * - **Sweep único de arranque** (`onApplicationBootstrap`, no un scheduler):
 *   cubre EXCLUSIVAMENTE lo que un crash de backend pudo dejar a medias sin
 *   llegar a agendar su propio reintento por evento (el proceso murió antes
 *   de ese paso). Corre una vez por arranque de proceso, nunca en un
 *   intervalo — no es polling disfrazado de reconciliador.
 * - **Deadline por evaluación** (corrección 2026-07-31, `processEvaluationDeadline`):
 *   agendado una única vez al obtener un `precheckJobId` real
 *   (`evaluation-request.service.ts`), cubre lo que ni el push ni el sweep
 *   cubren — precheck-service ya aceptó el job pero su proceso muere por
 *   completo antes de avisar nada, así que ni su propio watchdog interno
 *   llega a correr. Dispara como máximo dos veces por evaluación (un
 *   chequeo inicial y, si hace falta, una única extensión) — nunca una
 *   cadena abierta de reintentos.
 */
@Injectable()
@Processor(Q_SIMPLIFICA_RECONCILE, { concurrency: 5 })
export class SimplificaEvaluationReconcileProcessor
  extends WorkerHost
  implements OnApplicationBootstrap
{
  private readonly logger = new Logger(
    SimplificaEvaluationReconcileProcessor.name,
  );

  constructor(
    private readonly commercialCheckRepo: SimplificaCommercialCheckRepository,
    private readonly callbackRepo: SimplificaEvaluationCallbackRepository,
    private readonly evaluationRequestService: SimplificaEvaluationRequestService,
    private readonly lateResultGuard: SimplificaLateResultGuardService,
    private readonly completion: SimplificaEvaluationCompletionService,
    private readonly callbackRetryService: SimplificaCallbackRetryService,
    private readonly config: ConfigService,
    private readonly precheckClient: PrecheckClientService,
    @InjectQueue(Q_SIMPLIFICA_RECONCILE)
    private readonly recoveryQueue: Queue,
  ) {
    super();
  }

  /**
   * Sweep único al arrancar el proceso — NO un timer. Ver docstring de la
   * clase: cubre solo lo que un crash pudo dejar sin ningún evento agendado.
   */
  async onApplicationBootstrap(): Promise<void> {
    const result = await this.runStartupSweep();
    if (result.evaluations.recovered > 0 || result.callbacks.recovered > 0) {
      this.logger.log(
        `Sweep de arranque: evaluations(scanned=${result.evaluations.scanned}, recovered=${result.evaluations.recovered}, errors=${result.evaluations.errors}) ` +
          `callbacks(scanned=${result.callbacks.scanned}, recovered=${result.callbacks.recovered}, errors=${result.callbacks.errors})`,
      );
    }
  }

  async runStartupSweep(): Promise<StartupSweepResult> {
    const evaluations = await this.sweepStaleEvaluations();
    const callbacks = await this.sweepDueCallbacks();
    return { evaluations, callbacks };
  }

  private async sweepStaleEvaluations(): Promise<SweepPathResult> {
    const olderThan = new Date(Date.now() - this.staleMs());
    const rows = await this.commercialCheckRepo.findStaleActiveEvaluations(
      olderThan,
      this.batchLimit(),
    );

    let recovered = 0;
    let errors = 0;
    for (const row of rows) {
      // Solo "nunca se creó el job en precheck" necesita acción del lado de
      // backend — si ya tiene precheckJobId, precheck-service empuja la
      // finalización solo cuando termine, sin que backend tenga que hacer
      // nada (el sweep no re-encola polling: ya no existe).
      if (row.evaluationStatus !== 'requested' || row.precheckJobId) {
        continue;
      }
      try {
        await this.evaluationRequestService.resumeRequestedEvaluation(row);
        recovered++;
      } catch (error) {
        errors++;
        this.logger.warn(
          `Sweep de arranque (evaluación) falló commercialCheckId=${row.commercialCheckId}: ${errorMessage(error)}`,
        );
      }
    }

    return { scanned: rows.length, recovered, errors };
  }

  private async sweepDueCallbacks(): Promise<SweepPathResult> {
    const rows = await this.callbackRepo.findDueCallbacks(
      new Date(),
      this.batchLimit(),
    );

    let recovered = 0;
    let errors = 0;
    for (const row of rows) {
      try {
        await this.lateResultGuard.handleCallback(row);
        recovered++;
      } catch (error) {
        errors++;
        this.logger.warn(
          `Sweep de arranque (callback) falló callbackId=${row.callbackId} commercialCheckId=${row.commercialCheckId}: ${errorMessage(error)}`,
        );
        // Ya no hay un próximo sweep que lo vuelva a descubrir — hay que
        // agendar el siguiente intento como evento acá mismo.
        await this.callbackRetryService.scheduleRetry(row.callbackId);
      }
    }

    return { scanned: rows.length, recovered, errors };
  }

  // -------------------------------------------------------------------
  // Reintentos por evento — consumidos desde acá, agendados desde otro lado
  // -------------------------------------------------------------------

  process(job: Job<RecoveryJobData>) {
    return withJobSpan(
      undefined,
      `bullmq.${Q_SIMPLIFICA_RECONCILE}.process`,
      () => this.processInner(job),
    );
  }

  private async processInner(
    job: Job<RecoveryJobData>,
  ): Promise<{ status: string }> {
    switch (job.name) {
      case SIMPLIFICA_EVALUATION_RETRY_JOB_NAME:
        return this.processEvaluationRetry(
          job as Job<SimplificaEvaluationRetryJobData>,
        );
      case SIMPLIFICA_CALLBACK_RETRY_JOB_NAME:
        return this.processCallbackRetry(
          job as Job<SimplificaCallbackRetryJobData>,
        );
      case SIMPLIFICA_EVALUATION_DEADLINE_JOB_NAME:
        return this.processEvaluationDeadline(
          job as Job<SimplificaEvaluationDeadlineJobData>,
        );
      default:
        this.logger.warn(
          `Job ignorado en ${Q_SIMPLIFICA_RECONCILE}: name=${job.name}, id=${job.id}`,
        );
        return { status: 'ignored' };
    }
  }

  /**
   * Reintenta `POST /validate` para una fila que se quedó en `requested`
   * sin `precheck_job_id`. El backoff entre intentos lo maneja BullMQ
   * nativamente (`EVALUATION_RETRY_JOB_OPTS` en el `add()` original) — acá
   * solo se detecta el último intento para cerrar la fila en vez de dejar
   * que se pierda silenciosamente.
   */
  private async processEvaluationRetry(
    job: Job<SimplificaEvaluationRetryJobData>,
  ): Promise<{ status: string }> {
    const row = await this.commercialCheckRepo.findById(
      job.data.commercialCheckId,
    );
    if (!row) {
      this.logger.warn(
        `commercial_checks no encontrado en reintento commercialCheckId=${job.data.commercialCheckId}`,
      );
      return { status: 'not_found' };
    }
    if (row.evaluationStatus !== 'requested' || row.precheckJobId) {
      // Otro camino (un reintento manual del usuario, etc.) ya lo resolvió.
      return { status: 'already_resolved' };
    }

    try {
      await this.evaluationRequestService.resumeRequestedEvaluation(row);
      return { status: 'recovered' };
    } catch (error) {
      const attemptsAllowed = job.opts.attempts ?? 1;
      const isLastAttempt = job.attemptsMade + 1 >= attemptsAllowed;
      if (isLastAttempt && row.mode) {
        // Se agotaron los reintentos — nunca se deja la fila muda: se
        // cierra como falla técnica para que SIMPLIFICA se entere igual
        // ("toda la información que debe llegar, llegue"). No hay
        // precheckJobId real (nunca se llegó a crear el job) — el `jobId`
        // que ve SIMPLIFICA en el payload de falla técnica queda vacío.
        await this.completion.completeTechnical(
          row.commercialCheckId,
          '',
          row.mode,
          'failed',
        );
        this.logger.warn(
          `Reintento de evaluación agotado, cerrada como falla técnica commercialCheckId=${row.commercialCheckId}: ${errorMessage(error)}`,
        );
        return { status: 'exhausted' };
      }
      throw error; // BullMQ reprograma el siguiente intento (backoff nativo).
    }
  }

  /**
   * Reintenta la entrega de un callback ya encolado. Si vuelve a fallar,
   * delega en `SimplificaCallbackRetryService` (mismo punto que usa la
   * entrega inmediata) para registrar el intento y agendar el siguiente —
   * nunca reimplementa ese backoff acá.
   */
  private async processCallbackRetry(
    job: Job<SimplificaCallbackRetryJobData>,
  ): Promise<{ status: string }> {
    const row = await this.callbackRepo.findByCommercialCheckId(
      job.data.commercialCheckId,
    );
    if (!row) {
      this.logger.warn(
        `callback no encontrado en reintento commercialCheckId=${job.data.commercialCheckId}`,
      );
      return { status: 'not_found' };
    }
    if (row.status === 'delivered' || row.status === 'dead_letter') {
      return { status: 'already_resolved' };
    }

    try {
      await this.lateResultGuard.handleCallback(row);
      return { status: 'recovered' };
    } catch (error) {
      this.logger.warn(
        `Reintento de callback falló callbackId=${row.callbackId} commercialCheckId=${row.commercialCheckId}: ${errorMessage(error)}`,
      );
      await this.callbackRetryService.scheduleRetry(row.callbackId);
      return { status: 'retry_scheduled' };
    }
  }

  /**
   * Deadline defensivo de una evaluación con `precheckJobId` ya asignado
   * (corrección 2026-07-31, ver el doc comment de la clase). Nunca cierra a
   * ciegas solo porque no llegó push: antes de declarar falla técnica hace
   * un único chequeo activo de liveness (`GET /status/{jobId}`).
   *
   * - Fila ya resuelta (camino feliz normal) -> no hace nada.
   * - precheck-service inalcanzable -> falla técnica confirmada, cierra
   *   como `timed_out`.
   * - precheck-service responde que el job SÍ terminó (completed/error/
   *   timeout) pero el push nunca llegó (blip específico de esa entrega) ->
   *   se resuelve con ese resultado real, nunca se cierra a ciegas.
   * - `"processing"`: en `attempt: 1` da una única vuelta de gracia corta
   *   (`EVALUATION_DEADLINE_PROCESSING_GRACE_MS`) antes de decidir; en
   *   `attempt: 2` ya no extiende más, cierra como falla técnica.
   * - `"queued"` con `queuePosition: N`: la demora es cola legítima, no
   *   falla — en `attempt: 1` reprograma una única vez a
   *   `min(N, EVALUATION_DEADLINE_MAX_QUEUE_TURNS) × EVALUATION_DEADLINE_PER_TURN_MS`;
   *   en `attempt: 2` cierra igual, sin importar la posición.
   *
   * Nunca dispara una tercera vez: `attempt` solo vale 1 o 2, y `attempt: 2`
   * siempre termina en una resolución (nunca reprograma).
   */
  private async processEvaluationDeadline(
    job: Job<SimplificaEvaluationDeadlineJobData>,
  ): Promise<{ status: string }> {
    const { commercialCheckId, attempt } = job.data;
    const row = await this.commercialCheckRepo.findById(commercialCheckId);
    if (!row) {
      this.logger.warn(
        `commercial_checks no encontrado en deadline commercialCheckId=${commercialCheckId}`,
      );
      return { status: 'not_found' };
    }
    if (
      isTerminalEvaluationStatus(row.evaluationStatus) ||
      !row.precheckJobId ||
      !row.mode
    ) {
      // Camino feliz: el push ya resolvió la fila antes de que este job
      // disparara (o nunca llegó a tener jobId, cubierto por
      // processEvaluationRetry). No hay nada que cancelar activamente —
      // este chequeo simplemente resulta en un no-op.
      return { status: 'already_resolved' };
    }

    let statusResult;
    try {
      statusResult = await this.precheckClient.getStatus(row.precheckJobId);
    } catch (error) {
      await this.completion.completeTechnical(
        row.commercialCheckId,
        row.precheckJobId,
        row.mode,
        'timed_out',
      );
      this.logger.warn(
        `Deadline de evaluación: precheck-service inalcanzable, cerrada como falla técnica commercialCheckId=${commercialCheckId}: ${errorMessage(error)}`,
      );
      return { status: 'closed_unreachable' };
    }

    switch (statusResult.status) {
      case 'completed':
        await this.completion.completeWithDecision(
          row.commercialCheckId,
          row.precheckJobId,
          row.mode,
        );
        return { status: 'recovered_completed' };
      case 'error':
        await this.completion.completeTechnical(
          row.commercialCheckId,
          row.precheckJobId,
          row.mode,
          'failed',
        );
        return { status: 'recovered_error' };
      case 'timeout':
        await this.completion.completeTechnical(
          row.commercialCheckId,
          row.precheckJobId,
          row.mode,
          'timed_out',
        );
        return { status: 'recovered_timeout' };
      case 'processing':
      case 'queued': {
        if (attempt >= 2) {
          await this.completion.completeTechnical(
            row.commercialCheckId,
            row.precheckJobId,
            row.mode,
            'timed_out',
          );
          this.logger.warn(
            `Deadline de evaluación agotado tras la única extensión, cerrada como falla técnica commercialCheckId=${commercialCheckId} status=${statusResult.status}`,
          );
          return { status: 'closed_after_extension' };
        }
        const extraDelayMs =
          statusResult.status === 'processing'
            ? EVALUATION_DEADLINE_PROCESSING_GRACE_MS
            : Math.min(
                statusResult.queuePosition ?? 1,
                EVALUATION_DEADLINE_MAX_QUEUE_TURNS,
              ) * EVALUATION_DEADLINE_PER_TURN_MS;
        const extendedJobData: SimplificaEvaluationDeadlineJobData = {
          commercialCheckId,
          attempt: 2,
        };
        await this.recoveryQueue.add(
          SIMPLIFICA_EVALUATION_DEADLINE_JOB_NAME,
          extendedJobData,
          { delay: extraDelayMs, jobId: `deadline:${commercialCheckId}:2` },
        );
        return { status: 'extended' };
      }
      default:
        return { status: 'unknown_status' };
    }
  }

  // -------------------------------------------------------------------
  // Configuración (sweep de arranque)
  // -------------------------------------------------------------------

  private staleMs(): number {
    return this.readPositiveNumberConfig(
      'SIMPLIFICA_RECONCILE_STALE_MS',
      DEFAULT_RECONCILE_STALE_MS,
    );
  }

  private batchLimit(): number {
    return this.readPositiveNumberConfig(
      'SIMPLIFICA_RECONCILE_BATCH_LIMIT',
      DEFAULT_RECONCILE_BATCH_LIMIT,
    );
  }

  private readPositiveNumberConfig(key: string, fallback: number): number {
    const raw = this.config.get<string | number>(key);
    const parsed = typeof raw === 'number' ? raw : Number(raw);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
  }
}
