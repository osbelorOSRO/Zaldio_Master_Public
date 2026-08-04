import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  IWebsocketNotifierGateway,
  WEBSOCKET_NOTIFIER_GATEWAY,
} from '../../websocket-notifier/interfaces/websocket-notifier-gateway.interface';
import { ThreadAssignmentService } from './thread-assignment.service';
import { ThreadSlaSchedulerService } from './thread-sla-scheduler.service';
import type { ThreadControlSnapshot, ThreadRow } from './thread-domain.types';

/**
 * Servicio hoja: no depende de Query/Control/AssignmentUseCase.
 * Encapsula la traduccion de estado de thread -> evento websocket + SLA scheduling.
 */
@Injectable()
export class ThreadNotificationService {
  private readonly logger = new Logger(ThreadNotificationService.name);

  constructor(
    @Inject(WEBSOCKET_NOTIFIER_GATEWAY)
    private readonly websocketNotifier: IWebsocketNotifierGateway,
    private readonly assignment: ThreadAssignmentService,
    private readonly slaScheduler: ThreadSlaSchedulerService,
  ) {}

  private isMetaInboxDebugEnabled(): boolean {
    return process.env.WS_META_INBOX_DEBUG === 'true';
  }

  private logMetaInboxDebug(
    event: 'thread-upsert:dispatch' | 'thread-upsert:sent',
    payload: Record<string, unknown>,
  ): void {
    if (!this.isMetaInboxDebugEnabled()) return;
    this.logger.debug(
      `[DEBUG-metaInboxThreadNotify] ${event} ${JSON.stringify(payload)}`,
    );
  }

  async notifyThreadUpsert(thread: ThreadControlSnapshot): Promise<void> {
    const settings = await this.assignment.getSettings();
    void this.slaScheduler.scheduleForThread(thread, settings);
    const payload = {
      threadId: thread.threadId,
      sessionId: thread.sessionId,
      actorExternalId: thread.actorExternalId,
      objectType: thread.objectType,
      sourceChannel: thread.sourceChannel,
      threadStatus: thread.threadStatus,
      attentionMode: thread.attentionMode,
      threadStage: thread.threadStage,
      assignedUserId: thread.assignedUserId,
      assignedUsername: thread.assignedUsername || undefined,
      assignedDisplayName: thread.assignedDisplayName || undefined,
      assignedAt: thread.assignedAt?.toISOString(),
      assignmentSource: thread.assignmentSource,
      queueEnteredAt: thread.queueEnteredAt?.toISOString(),
      queueBusinessAgeMs: thread.queueBusinessAgeMs,
      queueAlertLevel: thread.queueAlertLevel,
      queueSlaRunning: thread.queueSlaRunning,
      queueSlaPaused: thread.queueSlaPaused,
      queueSlaEvaluatedAt: thread.queueSlaEvaluatedAt?.toISOString() || null,
      lastMessageText: thread.lastMessageText,
      lastDirection: thread.lastDirection,
      lastMessageAt: thread.lastMessageAt?.toISOString(),
    };

    this.logMetaInboxDebug('thread-upsert:dispatch', {
      sessionId: payload.sessionId,
      assignedUserId: payload.assignedUserId ?? null,
      threadStatus: payload.threadStatus,
      attentionMode: payload.attentionMode,
      lastMessageAt: payload.lastMessageAt ?? null,
      lastDirection: payload.lastDirection ?? null,
    });

    await this.websocketNotifier.notificarMetaInboxThreadUpsert(payload);

    this.logMetaInboxDebug('thread-upsert:sent', {
      sessionId: payload.sessionId,
      assignedUserId: payload.assignedUserId ?? null,
      threadStatus: payload.threadStatus,
      attentionMode: payload.attentionMode,
      lastMessageAt: payload.lastMessageAt ?? null,
      lastDirection: payload.lastDirection ?? null,
    });
  }

  async notifyThreadRowUpsert(thread: ThreadRow): Promise<void> {
    await this.notifyThreadUpsert(this.toThreadSnapshot(thread));
  }

  toThreadSnapshot(thread: ThreadRow): ThreadControlSnapshot {
    return {
      threadId: thread.threadId,
      sessionId: thread.sessionId,
      actorExternalId: thread.actorExternalId,
      objectType: thread.objectType,
      sourceChannel: thread.sourceChannel,
      threadStatus: thread.threadStatus,
      attentionMode: thread.attentionMode,
      threadStage: thread.threadStage,
      assignedUserId: thread.assignedUserId,
      assignedUsername: thread.assignedUsername,
      assignedDisplayName: thread.assignedDisplayName,
      assignedAt: thread.assignedAt ? new Date(thread.assignedAt) : null,
      assignmentSource: thread.assignmentSource,
      lastAssignedUserId: thread.lastAssignedUserId,
      queueEnteredAt: thread.queueEnteredAt
        ? new Date(thread.queueEnteredAt)
        : null,
      stageControl:
        ((thread.metadata as Record<string, unknown> | null)
          ?.stage_control as Record<string, unknown> | null) ?? null,
      lastMessageText: thread.lastMessageText,
      lastDirection: thread.lastDirection,
      lastMessageAt: thread.lastMessageAt
        ? new Date(thread.lastMessageAt)
        : null,
      queueBusinessAgeMs: thread.queueBusinessAgeMs,
      queueAlertLevel: thread.queueAlertLevel,
      queueSlaRunning: thread.queueSlaRunning,
      queueSlaPaused: thread.queueSlaPaused,
      queueSlaEvaluatedAt: thread.queueSlaEvaluatedAt,
    };
  }
}
