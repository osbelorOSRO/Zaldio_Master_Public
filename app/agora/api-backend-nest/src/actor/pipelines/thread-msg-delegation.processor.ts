import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { Q_THREAD_MSG_DELEGATION } from '../../queues/queues.constants';
import { withJobSpan } from '../../shared/otel-bullmq';
import { IntegrationConfigService } from '../../integration-config/integration-config.service';
import { resolveIntegrationType } from '../../shared/resolve-integration-type';
import { ThreadMsgDelegationJobPayload } from '../../queues/queue-payloads.types';
import { SimplificaMessagePublisherService } from './services/simplifica-message-publisher.gateway';

// Fase B (2026-08-01, "salida de N8N"): este procesador ya NO llama a
// ningún webhook N8N — retirado del todo, no solo desactivado. Antes tenía
// una rama SIMPLIFICA y, si esa no aplicaba, caía a un POST al webhook de
// N8N (con su propio filtrado de reacciones/stickers y transcripción de
// media antes de delegar). Esa rama de respaldo se elimina completa junto
// con el filtrado/transcripción que solo ella usaba (preparePayloadForDelegation
// y sus helpers) — nada más los invocaba. Ver el documento de alcance
// (Zaldio_Master/simplifica/alcance_salida_n8n_contacto_lead_v1.md) para el
// hallazgo señalado ahí: SIMPLIFICA nunca pasó por ese filtrado/transcripción
// (llamaba a simplificaPublisher.publish con el env crudo) — posible hueco
// preexistente, no corregido acá, fuera de este alcance puntual.
@Injectable()
@Processor(Q_THREAD_MSG_DELEGATION, { concurrency: 1 })
export class ThreadMsgDelegationProcessor extends WorkerHost {
  private readonly logger = new Logger(ThreadMsgDelegationProcessor.name);

  constructor(
    private readonly integrationConfig: IntegrationConfigService,
    private readonly simplificaPublisher: SimplificaMessagePublisherService,
  ) {
    super();
  }

  process(job: Job<ThreadMsgDelegationJobPayload>) {
    return withJobSpan(
      job.data._otel,
      `bullmq.${Q_THREAD_MSG_DELEGATION}.process`,
      () => this.processInner(job),
    );
  }

  private async processInner(job: Job<ThreadMsgDelegationJobPayload>) {
    if (job.name !== 'thread.msg.delegation') {
      this.logger.warn(
        `Job ignorado en ${Q_THREAD_MSG_DELEGATION}: name=${job.name}, id=${job.id}`,
      );
      return { status: 'ignored' };
    }

    const env = job.data;
    const intType = resolveIntegrationType(
      String(env.provider || 'META'),
      String(env.objectType || 'PAGE'),
    );
    const intConfig = await this.integrationConfig.getConfig(intType);
    if (
      env.attentionMode === 'SIMPLIFICA' &&
      (intConfig as typeof intConfig & { simplifica_enabled?: boolean })
        .simplifica_enabled
    ) {
      await this.simplificaPublisher.publish(
        env as unknown as Record<string, unknown>,
      );
      this.logger.log(
        `FLOW[THREAD_DELEGATION] SIMPLIFICA accepted externalEventId=${env.externalEventId}, sessionId=${env.sessionId}`,
      );
      return {
        status: 'accepted',
        pending: false,
        metadata: { source: 'simplifica' },
      };
    }

    this.logger.log(
      `FLOW[THREAD_DELEGATION] skip externalEventId=${env?.externalEventId}, sessionId=${env.sessionId} reason=not_simplifica`,
    );
    return { status: 'skipped', reason: 'not_simplifica' };
  }
}
