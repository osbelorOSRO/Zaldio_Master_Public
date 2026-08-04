import { Injectable, Logger } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { ConfigService } from '@nestjs/config';
import { Queue } from 'bullmq';
import { Q_SIMPLIFICA_RECONCILE } from '../../queues/queues.constants';
import {
  SIMPLIFICA_CALLBACK_RETRY_JOB_NAME,
  DEFAULT_CALLBACK_BACKOFF_BASE_MS,
  DEFAULT_CALLBACK_BACKOFF_MAX_MS,
  DEFAULT_CALLBACK_MAX_ATTEMPTS,
} from '../constants/reconcile.constants';
import { SimplificaEvaluationCallbackRepository } from '../repositories/evaluation-callback.repository';

export interface SimplificaCallbackRetryJobData {
  readonly commercialCheckId: string;
}

/**
 * Único punto que agenda un reintento de entrega de callback
 * (ADR_SIMPLIFICA_PRECHECK_ENTREGA_EVENT_DRIVEN_2026-07-28 — cero polling).
 * Lo usan dos llamadores que de otro modo se pisarían si cada uno
 * reimplementara su propio backoff: la entrega inmediata
 * (`evaluation-completion.service.ts`, tras el primer intento) y el propio
 * job de reintento (`evaluation-reconcile.processor.ts`, tras un reintento
 * fallido). Sin dependencia hacia ninguno de los dos — evita el ciclo que
 * se daría si el processor (que ya depende de completion.service para
 * cerrar evaluaciones agotadas) también dependiera de él para esto.
 *
 * Registra el intento fallido en la fila (auditable: attempts/dead_letter)
 * Y agenda el próximo intento como evento — nunca uno sin el otro, porque ya
 * no existe ningún barrido periódico que "descubra" una fila `failed`
 * huérfana más adelante.
 */
@Injectable()
export class SimplificaCallbackRetryService {
  private readonly logger = new Logger(SimplificaCallbackRetryService.name);

  constructor(
    private readonly callbackRepo: SimplificaEvaluationCallbackRepository,
    private readonly config: ConfigService,
    @InjectQueue(Q_SIMPLIFICA_RECONCILE)
    private readonly recoveryQueue: Queue,
  ) {}

  async scheduleRetry(callbackId: string): Promise<void> {
    const updated = await this.callbackRepo.recordDeliveryFailure(callbackId, {
      baseBackoffMs: this.backoffBaseMs(),
      maxBackoffMs: this.backoffMaxMs(),
      maxAttempts: this.maxAttempts(),
    });
    if (!updated) {
      // Ya estaba delivered/dead_letter (otro camino lo resolvió primero) —
      // nada que agendar.
      return;
    }
    if (updated.status === 'dead_letter') {
      this.logger.warn(
        `Callback agotó reintentos, queda dead_letter callbackId=${callbackId} commercialCheckId=${updated.commercialCheckId}`,
      );
      return;
    }
    const delayMs = Math.max(0, updated.nextAttemptAt.getTime() - Date.now());
    const jobData: SimplificaCallbackRetryJobData = {
      commercialCheckId: updated.commercialCheckId,
    };
    await this.recoveryQueue.add(SIMPLIFICA_CALLBACK_RETRY_JOB_NAME, jobData, {
      jobId: `${updated.commercialCheckId}:callback-retry:${updated.attempts}`,
      delay: delayMs,
      // El backoff/attempts de este outbox lo llevan las columnas de
      // simplifica_evaluation_callbacks (attempts/next_attempt_at), no
      // BullMQ — cada intento es un job de un solo tiro con id propio
      // (`:callback-retry:N`); `attempts: 1` evita que el default de la
      // cola (`queues.module.ts`) reintente por su cuenta con OTRO backoff.
      attempts: 1,
    });
  }

  private backoffBaseMs(): number {
    return this.readPositiveNumberConfig(
      'SIMPLIFICA_RECONCILE_CALLBACK_BACKOFF_BASE_MS',
      DEFAULT_CALLBACK_BACKOFF_BASE_MS,
    );
  }

  private backoffMaxMs(): number {
    return this.readPositiveNumberConfig(
      'SIMPLIFICA_RECONCILE_CALLBACK_BACKOFF_MAX_MS',
      DEFAULT_CALLBACK_BACKOFF_MAX_MS,
    );
  }

  private maxAttempts(): number {
    return this.readPositiveNumberConfig(
      'SIMPLIFICA_RECONCILE_CALLBACK_MAX_ATTEMPTS',
      DEFAULT_CALLBACK_MAX_ATTEMPTS,
    );
  }

  private readPositiveNumberConfig(key: string, fallback: number): number {
    const raw = this.config.get<string | number>(key);
    const parsed = typeof raw === 'number' ? raw : Number(raw);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
  }
}
