import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma/prisma.service';
import type { IThreadGateway } from '../interfaces/thread-gateway.interface';
import { ThreadQueryService } from './thread-query.service';
import { ThreadNotificationService } from './thread-notification.service';
import { ThreadAssignmentUseCase } from './thread-assignment-usecase.service';
import { ThreadControlUseCase } from './thread-control-usecase.service';

// Re-export types that moved to thread-domain.types.ts / thread-schedule-sla.utils
// so existing consumers (thread-gateway.interface, thread-assignment.service,
// queue-sla.processor, specs) don't break.
export type {
  QueueSupervisionSnapshot,
  ThreadRow,
  ThreadIdentity,
  ThreadControlSnapshot,
  ThreadActorUser,
  ThreadAssignmentCandidate,
  ThreadSelectorInput,
} from './thread-domain.types';
export type {
  QueueAlertLevel,
  QueueTimingFields,
  ThreadAssignmentSettings,
  ThreadAssignmentMode,
  ThreadAssignmentScope,
  ThreadAssignmentScheduleEntry,
} from './thread-schedule-sla.utils';

import type {
  QueueSupervisionSnapshot,
  ThreadRow,
  ThreadIdentity,
  ThreadControlSnapshot,
  ThreadActorUser,
  ThreadAssignmentCandidate,
  ThreadSelectorInput,
} from './thread-domain.types';
import type {
  QueueAlertLevel,
  ThreadAssignmentSettings,
} from './thread-schedule-sla.utils';

/**
 * Fachada compatible con IThreadGateway y con el resto de consumidores del
 * repo (que hoy inyectan la clase concreta, no solo la interfaz). La logica
 * real vive en ThreadQueryService / ThreadNotificationService /
 * ThreadAssignmentUseCase / ThreadControlUseCase (Fase 6 del plan de refactor
 * de threads); este archivo solo delega para no romper rutas ni tests
 * existentes mientras se estabiliza la extraccion.
 */
@Injectable()
export class ThreadService implements IThreadGateway {
  constructor(
    private readonly query: ThreadQueryService,
    private readonly notification: ThreadNotificationService,
    private readonly assignmentUseCase: ThreadAssignmentUseCase,
    private readonly controlUseCase: ThreadControlUseCase,
  ) {}

  // ── Query ────────────────────────────────────────────────────────────────

  listThreads(input: {
    limit?: number;
    offset?: number;
    includeClosed?: boolean;
    statusView?: string;
    objectType?: string;
    attentionMode?: string;
    assignmentView?: string;
    user?: ThreadActorUser;
  }): Promise<ThreadRow[]> {
    return this.query.listThreads(input);
  }

  getStageTemplatePaths(stageActual: string): Promise<{
    stage_actual: string;
    caminos: Partial<Record<string, unknown>>[];
  }> {
    return this.query.getStageTemplatePaths(stageActual);
  }

  getThreadRow(sessionId: string): Promise<ThreadRow | null> {
    return this.query.getThreadRow(sessionId);
  }

  getThreadIdentity(sessionId: string): Promise<ThreadIdentity | null> {
    return this.query.getThreadIdentity(sessionId);
  }

  getThreadSnapshot(sessionId: string): Promise<ThreadControlSnapshot | null> {
    return this.query.getThreadSnapshot(sessionId);
  }

  resolveThreadByActor(
    actorExternalId: string,
    objectType: string,
    includeClosed = false,
  ): Promise<ThreadRow> {
    return this.query.resolveThreadByActor(
      actorExternalId,
      objectType,
      includeClosed,
    );
  }

  resolveSessionIdForAutomation(input: ThreadSelectorInput): Promise<string> {
    return this.query.resolveSessionIdForAutomation(input);
  }

  upsertThreadRecord(
    input: {
      sessionId: string;
      actorExternalId: string;
      objectType: string;
      sourceChannel: string | null;
      lastMessageText: string | null;
      lastDirection: 'INCOMING' | 'OUTGOING' | 'SYSTEM';
      lastMessageAt: Date;
      routingMetadata?: Record<string, unknown> | null;
    },
    client?: PrismaService | Prisma.TransactionClient,
  ): Promise<void> {
    return this.query.upsertThreadRecord(input, client);
  }

  invalidateThreadCache(sessionId: string): Promise<void> {
    return this.query.invalidateThreadCache(sessionId);
  }

  getQueueSupervisionSnapshot(): Promise<QueueSupervisionSnapshot> {
    return this.query.getQueueSupervisionSnapshot();
  }

  handleQueueSlaCrossing(data: {
    sessionId: string;
    level: QueueAlertLevel;
    queueEnteredAtMs: number;
  }): Promise<'notified' | 'rescheduled' | 'skipped'> {
    return this.query.handleQueueSlaCrossing(data);
  }

  // ── Notification ─────────────────────────────────────────────────────────

  notifyThreadUpsert(thread: ThreadControlSnapshot): Promise<void> {
    return this.notification.notifyThreadUpsert(thread);
  }

  // ── Assignment ───────────────────────────────────────────────────────────

  claimThread(sessionId: string, user: ThreadActorUser): Promise<ThreadRow> {
    return this.assignmentUseCase.claimThread(sessionId, user);
  }

  releaseThread(sessionId: string, user: ThreadActorUser): Promise<ThreadRow> {
    return this.assignmentUseCase.releaseThread(sessionId, user);
  }

  assignThread(
    sessionId: string,
    assigneeUserId: number,
    user: ThreadActorUser,
  ): Promise<ThreadRow> {
    return this.assignmentUseCase.assignThread(sessionId, assigneeUserId, user);
  }

  listAssignmentCandidates(
    sessionId: string,
    user: ThreadActorUser,
  ): Promise<ThreadAssignmentCandidate[]> {
    return this.assignmentUseCase.listAssignmentCandidates(sessionId, user);
  }

  getThreadAssignmentSettingsSnapshot(): Promise<ThreadAssignmentSettings> {
    return this.assignmentUseCase.getThreadAssignmentSettingsSnapshot();
  }

  // ── Control (transiciones nombradas + motor generico) ───────────────────

  ensureWhatsappThreadForContact(actorExternalId: string): Promise<ThreadRow> {
    return this.controlUseCase.ensureWhatsappThreadForContact(actorExternalId);
  }

  updateThreadControl(
    sessionId: string,
    input: {
      threadStatus?: string;
      attentionMode?: string;
      threadStage?: string;
      stageControl?: Record<string, unknown>;
    },
    eventSource: 'HUMAN' | 'N8N' | 'SYSTEM' | 'API' = 'HUMAN',
  ): Promise<{
    ok: boolean;
    threadStatus: string;
    attentionMode: string;
    threadStage: string;
    stageControl: Record<string, unknown> | null;
  }> {
    return this.controlUseCase.updateThreadControl(
      sessionId,
      input,
      eventSource,
    );
  }

  archiveThread(
    sessionId: string,
    eventSource: 'HUMAN' | 'N8N' | 'SYSTEM' | 'API' = 'HUMAN',
  ): Promise<ThreadRow> {
    return this.controlUseCase.archiveThread(sessionId, eventSource);
  }

  closeThread(
    sessionId: string,
    eventSource: 'HUMAN' | 'N8N' | 'SYSTEM' | 'API' = 'HUMAN',
  ): Promise<ThreadControlSnapshot> {
    return this.controlUseCase.closeThread(sessionId, eventSource);
  }

  transferToHuman(
    sessionId: string,
    eventSource: 'HUMAN' | 'N8N' | 'SYSTEM' | 'API' = 'N8N',
  ): Promise<ThreadControlSnapshot> {
    return this.controlUseCase.transferToHuman(sessionId, eventSource);
  }

  changeThreadStage(
    sessionId: string,
    threadStage: string,
    eventSource: 'HUMAN' | 'N8N' | 'SYSTEM' | 'API' = 'N8N',
  ): Promise<ThreadControlSnapshot> {
    return this.controlUseCase.changeThreadStage(
      sessionId,
      threadStage,
      eventSource,
    );
  }

  patchStageControl(
    sessionId: string,
    patch: Record<string, unknown>,
    eventSource: 'HUMAN' | 'N8N' | 'SYSTEM' | 'API' = 'N8N',
  ): Promise<ThreadControlSnapshot> {
    return this.controlUseCase.patchStageControl(sessionId, patch, eventSource);
  }

  reopenThread(sessionId: string): Promise<ThreadRow> {
    return this.controlUseCase.reopenThread(sessionId);
  }

  updateThreadControlForAutomation(input: {
    sessionId?: string;
    actorExternalId?: string;
    objectType?: string;
    threadStatus?: string;
    attentionMode?: string;
    threadStage?: string;
    stageControl?: Record<string, unknown>;
  }): Promise<{
    ok: boolean;
    threadStatus: string;
    attentionMode: string;
    threadStage: string;
    stageControl: Record<string, unknown> | null;
    sessionId: string;
    thread: ThreadRow | null;
  }> {
    return this.controlUseCase.updateThreadControlForAutomation(input);
  }
}
