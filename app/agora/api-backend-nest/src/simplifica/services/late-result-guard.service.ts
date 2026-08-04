import { Injectable, Logger } from '@nestjs/common';
import { SimplificaDomainException } from '../errors/simplifica-domain.exception';
import { isTerminalCheckpointStatus } from '../constants/checkpoint.constants';
import { SimplificaCheckpointRepository } from '../repositories/checkpoint.repository';
import { SimplificaCommercialCheckRepository } from '../repositories/commercial-check.repository';
import {
  EvaluationCallbackRow,
  SimplificaEvaluationCallbackRepository,
} from '../repositories/evaluation-callback.repository';
import { SimplificaProcessedEventRepository } from '../repositories/processed-event.repository';
import { LateResultGuardOutcome } from './late-result-guard.types';
import { SimplificaWebhookPublisherService } from './simplifica-webhook-publisher.gateway';

/**
 * Guarda de "resultado tardío" (TASK-023, diseño técnico SIMPLIFICA v3
 * sección 9.4). Antes de convertir un callback de resultado de evaluación
 * en un evento de dominio para SIMPLIFICA, corre las 6 validaciones EN
 * ORDEN. Cualquier fallo descarta el callback SIN tocar el checkpoint —
 * un resultado viejo/inválido "se ignora y audita" (sección 9.4), nunca se
 * aplica al flujo.
 *
 * Un resultado válido se publica en el inbox HTTP de SIMPLIFICA. La fila de
 * callback solo pasa a `delivered` después de un HTTP 2xx; una excepción de
 * transporte queda propagada para que el reconciliador aplique su backoff.
 */
@Injectable()
export class SimplificaLateResultGuardService {
  private readonly logger = new Logger(SimplificaLateResultGuardService.name);

  constructor(
    private readonly checkpointRepo: SimplificaCheckpointRepository,
    private readonly commercialCheckRepo: SimplificaCommercialCheckRepository,
    private readonly callbackRepo: SimplificaEvaluationCallbackRepository,
    private readonly processedEventRepo: SimplificaProcessedEventRepository,
    private readonly webhookPublisher: SimplificaWebhookPublisherService,
  ) {}

  /**
   * Acepta el `commercialCheckId` (carga el callback durable ya encolado
   * por TASK-022) o directamente la fila de callback ya cargada por el
   * llamador — evita una lectura redundante cuando el caller ya la tiene
   * (p.ej. un test, o un futuro worker que itera callbacks `pending`).
   */
  async handleCallback(
    input: string | EvaluationCallbackRow,
  ): Promise<LateResultGuardOutcome> {
    const callback = await this.loadCallback(input);

    const commercialCheck = await this.commercialCheckRepo.findById(
      callback.commercialCheckId,
    );
    if (!commercialCheck) {
      throw new SimplificaDomainException(
        'NOT_FOUND',
        'commercial_check no encontrado para el callback',
        { commercialCheckId: callback.commercialCheckId },
      );
    }

    // El checkpoint se resuelve por el sessionId CANÓNICO (el de
    // commercial_check, fijado en la creación de la evaluación) — nunca por
    // el sessionId que trae el callback. Esa es, precisamente, la validación
    // 1: si difieren, el callback no pertenece a este hilo.
    const checkpoint = await this.checkpointRepo.findBySessionId(
      commercialCheck.sessionId,
    );
    if (!checkpoint) {
      throw new SimplificaDomainException(
        'NOT_FOUND',
        'Checkpoint no encontrado para el sessionId de la evaluación',
        { sessionId: commercialCheck.sessionId },
      );
    }

    // Validaciones 1-5 (sección 9.4), en orden, sin efectos secundarios.
    const reason =
      this.checkSessionMismatch(callback, commercialCheck) ??
      this.checkNotActiveEvaluation(checkpoint, commercialCheck) ??
      this.checkFingerprintMismatch(callback, commercialCheck) ??
      this.checkSuperseded(commercialCheck) ??
      this.checkIncompatibleNode(checkpoint);

    const eventId = this.buildEventId(commercialCheck.commercialCheckId);

    // Evita reprocesar una fila ya finalizada antes de llamar al webhook.
    // `findByEventId` solo mira filas `outcome='applied'` (migración
    // 20260728030000) — una fila `discarded` para este mismo eventId (p.ej.
    // un intento concurrente que llegó y falló el guard antes que este)
    // NUNCA cuenta como "ya procesado" acá, así que nunca frena una entrega
    // genuina en curso. Con push+reintentos por evento puede haber más de
    // un `handleCallback` en vuelo para el mismo commercialCheckId (la
    // entrega inmediata y un reintento agendado, por ejemplo) — este chequeo
    // solo detecta al que llega DESPUÉS de que otro ya entregó de verdad.
    if (!reason) {
      const existing = await this.processedEventRepo.findByEventId(eventId);
      if (existing) {
        this.logger.warn(
          `Callback duplicado ignorado: eventId=${eventId} commercialCheckId=${commercialCheck.commercialCheckId}`,
        );
        return { applied: false, reason: 'ALREADY_PROCESSED', eventId };
      }
    }

    // Validación 6 (descarte): auditoría, no idempotencia — `insertIfNew`
    // nunca conflictúa para `outcome='discarded'` (el índice único parcial
    // solo cubre `applied`), así que este INSERT siempre se aplica y jamás
    // bloquea el registro de una entrega real que termine más tarde.
    if (reason) {
      await this.processedEventRepo.insertIfNew({
        eventId,
        sessionId: commercialCheck.sessionId,
        commercialCheckId: commercialCheck.commercialCheckId,
        outcome: 'discarded',
        reason,
      });
      await this.callbackRepo.markDiscarded(callback.callbackId);
      this.logger.warn(
        `Resultado tardío descartado: eventId=${eventId} commercialCheckId=${commercialCheck.commercialCheckId} reason=${reason}`,
      );
      return { applied: false, reason, eventId };
    }

    // No se escribe `delivered` ni el ledger local antes de un 2xx. Ante un
    // timeout/error esta llamada lanza y es el llamador (entrega inmediata
    // o el job de reintento) quien agenda el próximo intento como evento —
    // ver `SimplificaCallbackRetryService`.
    await this.webhookPublisher.publishEvaluationResult({
      eventId,
      payload: callback.payload,
    });
    const ledgerOutcome = await this.processedEventRepo.insertIfNew({
      eventId,
      sessionId: commercialCheck.sessionId,
      commercialCheckId: commercialCheck.commercialCheckId,
      outcome: 'applied',
      reason: null,
    });
    if (ledgerOutcome.outcome === 'duplicate')
      return { applied: false, reason: 'ALREADY_PROCESSED', eventId };
    await this.callbackRepo.markDelivered(callback.callbackId);
    return { applied: true, eventId };
  }

  // -------------------------------------------------------------------
  // Validaciones 1-5 (sección 9.4) — puras, sin IO ni efectos.
  // -------------------------------------------------------------------

  private checkSessionMismatch(
    callback: EvaluationCallbackRow,
    commercialCheck: { sessionId: string },
  ): 'SESSION_MISMATCH' | undefined {
    return callback.sessionId === commercialCheck.sessionId
      ? undefined
      : 'SESSION_MISMATCH';
  }

  private checkNotActiveEvaluation(
    checkpoint: { activeEvaluationId: string | null },
    commercialCheck: { commercialCheckId: string },
  ): 'NOT_ACTIVE_EVALUATION' | undefined {
    return checkpoint.activeEvaluationId === commercialCheck.commercialCheckId
      ? undefined
      : 'NOT_ACTIVE_EVALUATION';
  }

  private checkFingerprintMismatch(
    callback: EvaluationCallbackRow,
    commercialCheck: { inputFingerprint: string | null },
  ): 'FINGERPRINT_MISMATCH' | undefined {
    const expected = commercialCheck.inputFingerprint;
    const actual = callback.inputFingerprint;
    return !expected || !actual || expected !== actual
      ? 'FINGERPRINT_MISMATCH'
      : undefined;
  }

  private checkSuperseded(commercialCheck: {
    evaluationStatus: string | null;
    replacedBy: string | null;
  }): 'SUPERSEDED' | undefined {
    return commercialCheck.evaluationStatus === 'superseded' ||
      commercialCheck.replacedBy !== null
      ? 'SUPERSEDED'
      : undefined;
  }

  private checkIncompatibleNode(checkpoint: {
    status: string;
  }): 'INCOMPATIBLE_NODE' | undefined {
    // Un checkpoint terminal no espera ningún resultado de evaluación
    // (sección 21.2: "un terminal no vuelve a activo sin evento explícito").
    return isTerminalCheckpointStatus(checkpoint.status)
      ? 'INCOMPATIBLE_NODE'
      : undefined;
  }

  private async loadCallback(
    input: string | EvaluationCallbackRow,
  ): Promise<EvaluationCallbackRow> {
    if (typeof input !== 'string') {
      return input;
    }
    const callback = await this.callbackRepo.findByCommercialCheckId(input);
    if (!callback) {
      throw new SimplificaDomainException(
        'NOT_FOUND',
        'Callback de evaluación no encontrado',
        { commercialCheckId: input },
      );
    }
    return callback;
  }

  private buildEventId(commercialCheckId: string): string {
    return `eval_result:${commercialCheckId}`;
  }
}
