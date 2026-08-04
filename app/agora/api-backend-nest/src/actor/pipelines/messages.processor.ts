import { Processor, WorkerHost, InjectQueue } from '@nestjs/bullmq';
import { Job, Queue } from 'bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../database/prisma/prisma.service';
import { ActorBootstrapService } from '../bootstrap/actor-bootstrap.service';
import { ActorScoringService } from '../scoring/actor-scoring.service';
import { ActorEventsService } from '../../actor-events/actor-events.service';
import {
  Q_META_MESSAGES,
  Q_MSG_DELEGATION,
  Q_THREAD_MSG_DELEGATION,
} from '../../queues/queues.constants';
import { MessageNormalizerService } from './services/message-normalizer.service';
import { DelegationGateService } from './services/delegation-gate.service';
import { IncomingMessagePersistenceService } from './services/incoming-message-persistence.service';
import { injectOtelToJob, withJobSpan } from '../../shared/otel-bullmq';
import { IntegrationConfigService } from '../../integration-config/integration-config.service';
import { resolveIntegrationType } from '../../shared/resolve-integration-type';
import {
  MessagePipelineJobPayload,
  ThreadMsgDelegationJobPayload,
} from '../../queues/queue-payloads.types';

type MessageDelegationJobPayload = {
  externalEventId: string;
  actorExternalId: string;
  occurredAt: string;
  payload: Record<string, unknown>;
  provider: string;
  objectType: string;
  _otel: Record<string, string>;
};

type PostCommitDelegationAction =
  | {
      type: 'thread-delegation';
      jobName: 'thread.msg.delegation';
      payload: ThreadMsgDelegationJobPayload;
      jobId: string;
      log: { externalEventId: string; sessionId: string };
    }
  | {
      type: 'message-delegation';
      jobName: 'msg.delegation';
      payload: MessageDelegationJobPayload;
      jobId: string;
      log: { externalEventId: string };
    };

@Injectable()
@Processor(Q_META_MESSAGES, { concurrency: 1 })
export class MessagesProcessor extends WorkerHost {
  private readonly logger = new Logger(MessagesProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly actorEvents: ActorEventsService,
    private readonly bootstrap: ActorBootstrapService,
    private readonly scoring: ActorScoringService,
    private readonly normalizer: MessageNormalizerService,
    private readonly delegationGate: DelegationGateService,
    private readonly messagePersistence: IncomingMessagePersistenceService,
    private readonly integrationConfig: IntegrationConfigService,
    @InjectQueue(Q_MSG_DELEGATION) private readonly delegationQueue: Queue,
    @InjectQueue(Q_THREAD_MSG_DELEGATION)
    private readonly threadDelegationQueue: Queue,
  ) {
    super();
  }

  process(job: Job<MessagePipelineJobPayload>): Promise<void> {
    if (
      job.name !== 'meta.message' &&
      job.name !== 'baileys.message' &&
      job.name !== 'fca.message'
    ) {
      this.logger.warn(
        `Job ignorado en ${Q_META_MESSAGES}: name=${job.name}, id=${job.id}`,
      );
      return Promise.resolve();
    }

    return withJobSpan(
      job.data._otel,
      `bullmq.${Q_META_MESSAGES}.process`,
      () => this.processInner(job),
    );
  }

  private async processInner(
    job: Job<MessagePipelineJobPayload>,
  ): Promise<void> {
    const env = job.data;
    this.logger.log(
      `FLOW[MESSAGE] start externalEventId=${env.externalEventId}`,
    );
    const eventKind =
      String(env?.eventType || '').replace(/^messaging\./, '') || 'unknown';
    const messageDirection = this.normalizer.resolveDirection(
      env?.payload || {},
      eventKind,
    );

    await this.prisma.$transaction(async (tx) => {
      await this.actorEvents.registerEvent({
        externalEventId: env.externalEventId,
        actorExternalId: env.actorExternalId,
        provider: env.provider,
        objectType: env.objectType,
        pipeline: env.pipeline,
        eventType: env.eventType,
        payload: env.payload,
        occurredAt: new Date(env.occurredAt),
      });
      this.logger.log(
        `FLOW[MESSAGE] event_history ok externalEventId=${env.externalEventId}`,
      );

      await this.bootstrap.ensureActorExists(tx, env.actorExternalId);
      this.logger.log(
        `FLOW[MESSAGE] bootstrap ok actorExternalId=${env.actorExternalId}`,
      );
    });

    if (eventKind === 'message_echo') {
      await this.messagePersistence.handlePageEcho(env);
      this.logger.log(
        `FLOW[MESSAGE] done externalEventId=${env.externalEventId}`,
      );
      return;
    }

    let inboxPersistResult: {
      inserted: boolean;
      primedFirstDelegate: boolean;
    } | null = null;
    if (this.delegationGate.isInboxMessageEvent(env?.eventType)) {
      inboxPersistResult =
        await this.messagePersistence.persistMessageSession(env);
      this.logger.log(
        `FLOW[MESSAGE] inbox persisted actor=${env.actorExternalId}`,
      );
      if (!inboxPersistResult.inserted) {
        this.logger.warn(
          `FLOW[MESSAGE] duplicate inbox event stop externalEventId=${env.externalEventId}`,
        );
        return;
      }
    } else {
      this.logger.log(
        `FLOW[MESSAGE] inbox skip non-message eventType=${env?.eventType}`,
      );
    }

    if (
      !this.delegationGate.isDelegableIncomingEvent(
        env?.provider,
        env?.eventType,
        messageDirection,
      )
    ) {
      this.logger.log(
        `FLOW[MESSAGE] delegation skipped actor=${env.actorExternalId} reason=non_delegable_event ` +
          `eventType=${env?.eventType || 'unknown'} direction=${messageDirection}`,
      );
      this.logger.log(
        `FLOW[MESSAGE] done externalEventId=${env.externalEventId}`,
      );
      return;
    }

    const postCommitActions = await this.prisma.$transaction<
      PostCommitDelegationAction[]
    >(async (tx) => {
      const actions: PostCommitDelegationAction[] = [];
      const delegationControl =
        await this.delegationGate.getDelegationControlState(
          tx,
          env.actorExternalId,
          String(env.objectType || 'PAGE'),
        );

      if (delegationControl?.blocked) {
        this.logger.log(
          `FLOW[MESSAGE] delegation skipped actor=${env.actorExternalId} reason=${delegationControl.reason} ` +
            `threadStatus=${delegationControl.threadStatus || 'null'} attentionMode=${delegationControl.attentionMode || 'null'}`,
        );
        if (
          delegationControl.reason === 'awaiting_first_incoming_delegate' &&
          delegationControl.sessionId
        ) {
          await this.delegationGate.clearAwaitingFirstIncomingDelegate(
            tx,
            delegationControl.sessionId,
          );
        }
        return actions;
      }

      if (
        delegationControl?.sessionId &&
        delegationControl.attentionMode === 'SIMPLIFICA'
      ) {
        const intType = resolveIntegrationType(
          String(env.provider || 'META'),
          String(env.objectType || 'PAGE'),
        );
        const intConfig = await this.integrationConfig.getConfig(intType);
        const simplificaEnabled = !!(
          intConfig as typeof intConfig & { simplifica_enabled?: boolean }
        ).simplifica_enabled;
        if (!simplificaEnabled) {
          this.logger.log(
            `FLOW[MESSAGE] thread delegation skipped: simplifica disabled for ${intType} actor=${env.actorExternalId}`,
          );
        } else {
          const threadDelegationPayload =
            await this.delegationGate.buildThreadDelegationPayload(
              tx,
              env,
              delegationControl,
            );
          actions.push({
            type: 'thread-delegation',
            jobName: 'thread.msg.delegation',
            payload: {
              ...threadDelegationPayload,
              _otel: injectOtelToJob(),
            } as ThreadMsgDelegationJobPayload,
            jobId: `thread_${env.externalEventId}`,
            log: {
              externalEventId: env.externalEventId,
              sessionId: delegationControl.sessionId,
            },
          });
        } // end simplifica_enabled
      }

      const state = await this.delegationGate.getLatestLifecycleState(
        tx,
        env.actorExternalId,
      );

      if (state === 'QUALIFIED') {
        this.logger.log(
          `FLOW[MESSAGE] inbox branch actor=${env.actorExternalId} state=QUALIFIED`,
        );
        return actions;
      }

      if (state === 'BLOCKED') {
        this.logger.log(
          `FLOW[MESSAGE] blocked branch stop actor=${env.actorExternalId}`,
        );
        return actions;
      }

      const { isTerminal } = await this.scoring.getLifecycleState(
        tx,
        env.actorExternalId,
      );

      if (isTerminal) {
        this.logger.log(
          `FLOW[MESSAGE] terminal gate stop actorExternalId=${env.actorExternalId}`,
        );
        return actions;
      }

      actions.push({
        type: 'message-delegation',
        jobName: 'msg.delegation',
        payload: {
          externalEventId: env.externalEventId,
          actorExternalId: env.actorExternalId,
          occurredAt: env.occurredAt,
          payload: env.payload,
          provider: env.provider,
          objectType: env.objectType,
          _otel: injectOtelToJob(),
        },
        jobId: env.externalEventId,
        log: { externalEventId: env.externalEventId },
      });

      return actions;
    });

    for (const action of postCommitActions) {
      if (action.type === 'thread-delegation') {
        await this.enqueueThreadDelegation(action, job);
        this.logger.log(
          `FLOW[MESSAGE] thread delegated externalEventId=${action.log.externalEventId} sessionId=${action.log.sessionId}`,
        );
        continue;
      }

      await this.enqueueMessageDelegation(action, job);
      this.logger.log(
        `FLOW[MESSAGE] delegated externalEventId=${action.log.externalEventId}`,
      );
    }

    this.logger.log(
      `FLOW[MESSAGE] done externalEventId=${env.externalEventId}`,
    );
  }

  private async enqueueThreadDelegation(
    action: Extract<PostCommitDelegationAction, { type: 'thread-delegation' }>,
    parentJob: Job<MessagePipelineJobPayload>,
  ): Promise<void> {
    try {
      await this.threadDelegationQueue.add(action.jobName, action.payload, {
        jobId: action.jobId,
        attempts: 5,
        backoff: { type: 'exponential', delay: 5000 },
        removeOnComplete: 5000,
        removeOnFail: 5000,
      });
    } catch (error: unknown) {
      this.logPostCommitEnqueueFailure({
        queue: Q_THREAD_MSG_DELEGATION,
        jobName: action.jobName,
        jobId: action.jobId,
        externalEventId: action.log.externalEventId,
        parentJob,
        error,
      });
      throw error;
    }
  }

  private async enqueueMessageDelegation(
    action: Extract<PostCommitDelegationAction, { type: 'message-delegation' }>,
    parentJob: Job<MessagePipelineJobPayload>,
  ): Promise<void> {
    try {
      await this.delegationQueue.add(action.jobName, action.payload, {
        jobId: action.jobId,
        attempts: 5,
        backoff: { type: 'exponential', delay: 5000 },
        removeOnComplete: 5000,
        removeOnFail: 5000,
      });
    } catch (error: unknown) {
      this.logPostCommitEnqueueFailure({
        queue: Q_MSG_DELEGATION,
        jobName: action.jobName,
        jobId: action.jobId,
        externalEventId: action.log.externalEventId,
        parentJob,
        error,
      });
      throw error;
    }
  }

  private logPostCommitEnqueueFailure(params: {
    queue: string;
    jobName: string;
    jobId: string;
    externalEventId: string;
    parentJob: Job<MessagePipelineJobPayload>;
    error: unknown;
  }): void {
    this.logger.error(
      `FLOW[MESSAGE] post_commit_enqueue_failed ${JSON.stringify({
        queue: params.queue,
        jobName: params.jobName,
        jobId: params.jobId,
        externalEventId: params.externalEventId,
        parentJobId: params.parentJob.id ?? null,
        parentAttempt: (params.parentJob.attemptsMade ?? 0) + 1,
        parentAttemptsConfigured: params.parentJob.opts?.attempts ?? null,
        error: this.sanitizeError(params.error),
      })}`,
    );
  }

  private sanitizeError(error: unknown): { name: string; message: string } {
    if (error instanceof Error) {
      return {
        name: error.name,
        message: error.message,
      };
    }

    return {
      name: 'UnknownError',
      message: String(error),
    };
  }
}
