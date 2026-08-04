import { Injectable, Logger } from '@nestjs/common';
import {
  CommercialCheckRow,
  SimplificaCommercialCheckRepository,
} from '../repositories/commercial-check.repository';
import { SimplificaEvaluationCallbackRepository } from '../repositories/evaluation-callback.repository';
import { SimplificaBootstrapRepository } from '../repositories/bootstrap.repository';
import { SimplificaCheckpointRepository } from '../repositories/checkpoint.repository';
import { PrecheckClientService } from '../precheck/precheck-client.gateway';
import { PrecheckTechnicalError } from '../precheck/precheck.errors';
import {
  PrecheckMode,
  PrecheckSubscriberInfo,
} from '../precheck/precheck.types';
import { deriveBusinessOutcome } from './evaluation-outcome.util';
import { SimplificaLateResultGuardService } from './late-result-guard.service';
import { SimplificaCallbackRetryService } from './evaluation-callback-retry.service';
import { ContactService } from '../../meta-inbox/services/contact.service';

/** Estados terminales sobre los que se asegura el outbox de callback. */
const CALLBACK_ELIGIBLE_STATUSES: ReadonlySet<string> = new Set([
  'completed',
  'failed',
  'timed_out',
]);

/**
 * Lógica compartida de "un job de precheck llegó a estado terminal" —
 * extraída de `evaluation-poll.processor.ts` (ADR_SIMPLIFICA_PRECHECK_
 * ENTREGA_EVENT_DRIVEN_2026-07-28) para que dos caminos de entrada distintos
 * la reutilicen sin duplicar responsabilidades:
 *
 *   - el worker de polling existente (`evaluation-poll.processor.ts`), que
 *     sigue funcionando igual, como red de seguridad;
 *   - el nuevo receptor del push de precheck-service
 *     (`precheck-webhook.controller.ts`), camino primario.
 *
 * A propósito NO incluye reintento/backoff propio: quien orquesta el
 * reintento es cada llamador (el poll worker vía su propio backoff con
 * deadline; el receptor del push dejando que una excepción se propague como
 * 5xx, para que precheck-service reintente la entrega completa — "que toda
 * la información que debe llegar, llegue" nunca se da por completo hasta que
 * el callback a SIMPLIFICA quedó encolado).
 */
@Injectable()
export class SimplificaEvaluationCompletionService {
  private readonly logger = new Logger(
    SimplificaEvaluationCompletionService.name,
  );

  constructor(
    private readonly repo: SimplificaCommercialCheckRepository,
    private readonly callbackRepo: SimplificaEvaluationCallbackRepository,
    private readonly bootstrapRepo: SimplificaBootstrapRepository,
    private readonly checkpointRepo: SimplificaCheckpointRepository,
    private readonly precheckClient: PrecheckClientService,
    private readonly lateResultGuard: SimplificaLateResultGuardService,
    private readonly callbackRetryService: SimplificaCallbackRetryService,
    private readonly contactService: ContactService,
  ) {}

  /**
   * precheck reportó `completed`: trae la decisión real, deriva
   * business_outcome, persiste y asegura el callback.
   *
   * Bug encontrado en vivo 2026-07-31: precheck-service puede marcar un job
   * como `completed` (el job en sí terminó de ejecutarse) mientras su
   * contenido es en realidad una falla técnica (`result.error`, p.ej.
   * MovistarClick lento y el dato nunca cargó — `line_data_timeout`). En ese
   * caso `GET /decisions/{jobId}` responde 4xx, y el gateway nunca reintenta
   * un 4xx (`PrecheckTechnicalError`, code BAD_RESPONSE) — antes esa
   * excepción se dejaba propagar sin manejar, el webhook receiver respondía
   * 500 al push, y como el job nunca vuelve a cambiar de estado, precheck-
   * service reintentaba el mismo push cada pocos minutos para siempre
   * (confirmado en logs reales, mismo jobId repitiéndose indefinidamente).
   * Ahora se trata igual que un `error`/`timeout` reportado directamente en
   * el push: falla técnica, se marca y se asegura el callback hacia
   * SIMPLIFICA — nunca se deja una excepción sin manejar acá.
   */
  async completeWithDecision(
    commercialCheckId: string,
    jobId: string,
    mode: PrecheckMode,
  ): Promise<{ businessOutcome: string | null }> {
    let decisionResult;
    try {
      decisionResult = await this.precheckClient.getDecision(jobId, mode);
    } catch (error) {
      if (error instanceof PrecheckTechnicalError) {
        this.logger.warn(
          `getDecision falló técnicamente para un job reportado como completed — tratando como falla técnica jobId=${jobId} mode=${mode} code=${error.code}: ${error.message}`,
        );
        await this.completeTechnical(commercialCheckId, jobId, mode, 'failed');
        return { businessOutcome: null };
      }
      throw error;
    }
    const businessOutcome = deriveBusinessOutcome(decisionResult);
    // subscriber (dato comercial de APIX/retrieveSubscriber, Frente 2 del
    // alcance "salida de N8N, datos de contacto y análisis de lead",
    // 2026-08-01) se guarda aparte, NUNCA en `result` — ese campo es lo que
    // ensureCallback reenvía tal cual a SIMPLIFICA (`decision: row.result`),
    // y SIMPLIFICA no necesita ni debe recibir datos de contacto del
    // cliente, solo backend los usa para enriquecer meta_inbox_contacts.
    const { subscriber, ...decisionForStorage } = decisionResult;
    const updated = await this.repo.completeWithDecision(commercialCheckId, {
      result: decisionForStorage,
      businessOutcome,
    });
    const finalRow = updated ?? (await this.repo.findById(commercialCheckId));
    if (finalRow) {
      await this.ensureCallback(finalRow, mode, jobId, subscriber);
    }
    return { businessOutcome };
  }

  /** precheck reportó `error`/`timeout`: sin decisión que traer, solo marca y asegura el callback. */
  async completeTechnical(
    commercialCheckId: string,
    jobId: string,
    mode: PrecheckMode,
    kind: 'timed_out' | 'failed',
  ): Promise<void> {
    const updated =
      kind === 'timed_out'
        ? await this.repo.markTimedOut(commercialCheckId)
        : await this.repo.markFailed(commercialCheckId);
    const finalRow = updated ?? (await this.repo.findById(commercialCheckId));
    if (finalRow) {
      await this.ensureCallback(finalRow, mode, jobId, null);
    }
  }

  /**
   * Outbox de callback hacia SIMPLIFICA (TASK-023 entrega el HTTP real vía
   * `SimplificaLateResultGuardService` + el reconciliador). Idempotente:
   * `enqueueCallback` usa `ON CONFLICT DO NOTHING` sobre una idempotencyKey
   * determinística — un llamador que reintenta tras un fallo parcial nunca
   * duplica el callback.
   */
  async ensureCallback(
    row: CommercialCheckRow,
    mode: PrecheckMode,
    precheckJobId: string,
    subscriber: PrecheckSubscriberInfo | null | undefined,
  ): Promise<void> {
    if (
      !row.evaluationStatus ||
      !CALLBACK_ELIGIBLE_STATUSES.has(row.evaluationStatus)
    ) {
      return;
    }
    const [thread, checkpoint] = await Promise.all([
      this.bootstrapRepo.findThreadBySessionId(row.sessionId),
      this.checkpointRepo.findBySessionId(row.sessionId),
    ]);
    if (!thread) {
      throw new Error(
        `thread not found for evaluation callback sessionId=${row.sessionId}`,
      );
    }
    if (!thread.sourceChannel) {
      throw new Error(
        `canonical source channel missing for evaluation callback sessionId=${row.sessionId}`,
      );
    }
    if (!checkpoint) {
      throw new Error(
        `checkpoint not found for evaluation callback sessionId=${row.sessionId}`,
      );
    }

    // Frente 2 de "salida de N8N, datos de contacto y análisis de lead"
    // (2026-08-01): si esta evaluación trajo datos reales de
    // retrieveSubscriber, completa el contacto — el RUT es el gate único
    // (ver ContactService.applySubscriberInfoIfRutMissing), así que esta
    // llamada es segura de hacer siempre que haya identidad usable, incluso
    // en un reintento del mismo callback. Nunca bloquea el callback hacia
    // SIMPLIFICA: un fallo acá se loguea y se sigue de largo.
    if (subscriber?.hasUsableIdentity && subscriber.customerRut) {
      try {
        await this.contactService.applySubscriberInfoIfRutMissing({
          actorExternalId: thread.actorExternalId,
          objectType: thread.objectType,
          displayName: subscriber.fullName,
          firstName: subscriber.name,
          lastName: subscriber.lastName,
          rut: subscriber.customerRut,
          address: subscriber.address,
          comuna: subscriber.commune,
          region: subscriber.region,
          email: subscriber.email,
          note:
            row.checkType === 'lineas'
              ? 'RUT y líneas evaluadas'
              : 'RUT evaluado',
        });
      } catch (error) {
        this.logger.warn(
          `enriquecimiento de contacto desde retrieveSubscriber falló sessionId=${row.sessionId}: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }

    // Libera el gate de entrada (corrección 2026-08-01, ver
    // SimplificaCommercialCheckRepository.syncCheckpointActiveEvaluation
    // para el lado que lo activa): este método es el único punto compartido
    // donde CUALQUIER evaluación de CUALQUIER trámite llega a estado
    // terminal (completeWithDecision Y completeTechnical pasan por acá),
    // así que liberar el gate justo acá cubre los 4 trámites sin tocar cada
    // uno por separado. Idempotente si se llama más de una vez para la
    // misma fila (p.ej. la reafirmación de un push repetido ya terminal en
    // PrecheckWebhookController) — solo pone la bandera en false, nunca
    // falla si ya estaba en false.
    await this.checkpointRepo.clearInputGate(row.sessionId);

    const enqueueOutcome = await this.callbackRepo.enqueueCallback({
      commercialCheckId: row.commercialCheckId,
      sessionId: row.sessionId,
      mode,
      inputFingerprint: row.inputFingerprint,
      idempotencyKey: this.buildIdempotencyKey(row.commercialCheckId),
      payload: {
        commercialCheckId: row.commercialCheckId,
        sessionId: row.sessionId,
        actorId: checkpoint.actorId,
        channel: thread.sourceChannel,
        mode,
        jobId: row.precheckJobId ?? precheckJobId,
        evaluationStatus: row.evaluationStatus,
        businessOutcome: row.businessOutcome,
        decision: row.result ?? null,
      },
    });
    const callbackId =
      enqueueOutcome.outcome === 'inserted'
        ? enqueueOutcome.row.callbackId
        : (
            await this.callbackRepo.findByCommercialCheckId(
              row.commercialCheckId,
            )
          )?.callbackId;
    if (!callbackId) {
      // No debería pasar (el INSERT de arriba u otro anterior siempre deja
      // una fila) — sin callbackId no hay a qué agendarle un reintento.
      throw new Error(
        `callback no encontrado tras enqueueCallback commercialCheckId=${row.commercialCheckId}`,
      );
    }

    // Entrega inmediata (ADR_SIMPLIFICA_PRECHECK_ENTREGA_EVENT_DRIVEN_2026-07-28):
    // se intenta apenas el callback queda encolado, sin esperar nada. Si
    // falla (SIMPLIFICA caído, red, lo que sea), el propio fallo agenda su
    // reintento como evento (`SimplificaCallbackRetryService`) — nunca un
    // barrido periódico que lo descubra después. Un fallo acá nunca debe
    // tumbar el flujo que llamó a ensureCallback: el evento ya quedó
    // encolado de forma durable, la entrega se completará por el reintento.
    try {
      await this.lateResultGuard.handleCallback(row.commercialCheckId);
    } catch (error) {
      this.logger.warn(
        `entrega inmediata de callback falló, se agenda reintento por evento commercialCheckId=${row.commercialCheckId}: ${error instanceof Error ? error.message : String(error)}`,
      );
      await this.callbackRetryService.scheduleRetry(callbackId);
    }
  }

  private buildIdempotencyKey(commercialCheckId: string): string {
    return `simplifica_eval_callback:${commercialCheckId}`;
  }
}
