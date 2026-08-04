import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { Q_MSG_DELEGATION } from '../../queues/queues.constants';
import { withJobSpan } from '../../shared/otel-bullmq';
import {
  ISignalClassificationGateway,
  SIGNAL_CLASSIFICATION_GATEWAY,
} from './interfaces/signal-classification-gateway.interface';
import { ServiceAvailabilityService } from './service-availability.service';
import { MsgSignalResolutionService } from './services/msg-signal-resolution.service';
import { SignalClassificationContextService } from './services/signal-classification-context.service';
import { MessagePipelineJobPayload } from '../../queues/queue-payloads.types';

@Injectable()
@Processor(Q_MSG_DELEGATION, { concurrency: 1 })
export class MsgDelegationProcessor extends WorkerHost {
  private readonly logger = new Logger(MsgDelegationProcessor.name);

  constructor(
    private readonly context: SignalClassificationContextService,
    @Inject(SIGNAL_CLASSIFICATION_GATEWAY)
    private readonly signalGateway: ISignalClassificationGateway,
    private readonly resolution: MsgSignalResolutionService,
    private readonly availability: ServiceAvailabilityService,
  ) {
    super();
  }

  process(job: Job<MessagePipelineJobPayload>) {
    return withJobSpan(
      job.data._otel,
      `bullmq.${Q_MSG_DELEGATION}.process`,
      () => this.processInner(job),
    );
  }

  private async processInner(job: Job<MessagePipelineJobPayload>) {
    if (job.name !== 'msg.delegation') {
      this.logger.warn(
        `Job ignorado en ${Q_MSG_DELEGATION}: name=${job.name}, id=${job.id}`,
      );
      return {
        status: 'ignored',
        finalizedInline: true,
        metadata: { ignoredJobName: job.name },
      };
    }

    const env = job.data as MessagePipelineJobPayload;
    const eventKind =
      String(env.eventType || '').replace(/^messaging\./, '') || 'unknown';
    const context = await this.context.build({
      externalEventId: env.externalEventId,
      eventKind,
      isEcho: eventKind === 'message_echo',
    });

    this.logger.log(
      `FLOW[DELEGATION] start externalEventId=${env.externalEventId}, jobId=${job.id}, attempt=${job.attemptsMade}/${job.opts.attempts ?? 1}`,
    );

    this.availability.pingPrecheck(env.actorExternalId, env.externalEventId);

    const classification = await this.signalGateway.classify(context);

    this.availability.recordSignalClassification({
      actorExternalId: env.actorExternalId,
      externalEventId: env.externalEventId,
      ok: true,
      statusCode: 200,
      source: 'RAG',
    });

    const resolution = await this.resolution.resolve({
      externalEventId: env.externalEventId,
      actorExternalId: env.actorExternalId,
      result: classification,
      metadata: {
        source: 'rag.inline',
        sessionId: context.sessionId,
        eventKind: context.eventKind,
        queueName: Q_MSG_DELEGATION,
        jobId: String(job.id),
        jobName: job.name,
      },
    });

    this.logger.log(
      `FLOW[DELEGATION] resolved inline externalEventId=${env.externalEventId}, jobId=${job.id}, hasSignal=${resolution.hasSignal}, transitionEnqueued=${resolution.transitionEnqueued}`,
    );

    return resolution;
  }
}
