import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma/prisma.service';
import type {
  ThreadRow,
  ThreadIdentity,
  ThreadControlSnapshot,
  ThreadSelectorInput,
  ThreadActorUser,
  ThreadAssignmentCandidate,
  QueueSupervisionSnapshot,
} from '../services/thread.service';

export const THREAD_GATEWAY = Symbol('THREAD_GATEWAY');

export type {
  ThreadRow,
  ThreadIdentity,
  ThreadControlSnapshot,
  ThreadSelectorInput,
  ThreadActorUser,
  ThreadAssignmentCandidate,
  QueueSupervisionSnapshot,
};

export interface IThreadGateway {
  listThreads(input: {
    limit?: number;
    offset?: number;
    includeClosed?: boolean;
    statusView?: string;
    objectType?: string;
    attentionMode?: string;
    assignmentView?: string;
    user?: ThreadActorUser;
  }): Promise<ThreadRow[]>;
  ensureWhatsappThreadForContact(actorExternalId: string): Promise<ThreadRow>;
  getStageTemplatePaths(stageActual: string): Promise<{
    stage_actual: string;
    caminos: Partial<Record<string, unknown>>[];
  }>;
  updateThreadControl(
    sessionId: string,
    input: {
      threadStatus?: string;
      attentionMode?: string;
      threadStage?: string;
      stageControl?: Record<string, unknown>;
    },
    eventSource?: 'HUMAN' | 'N8N' | 'SYSTEM' | 'API',
  ): Promise<{
    ok: boolean;
    threadStatus: string;
    attentionMode: string;
    threadStage: string;
    stageControl: Record<string, unknown> | null;
  }>;
  reopenThread(sessionId: string): Promise<ThreadRow>;
  claimThread(sessionId: string, user: ThreadActorUser): Promise<ThreadRow>;
  releaseThread(sessionId: string, user: ThreadActorUser): Promise<ThreadRow>;
  assignThread(
    sessionId: string,
    assigneeUserId: number,
    user: ThreadActorUser,
  ): Promise<ThreadRow>;
  listAssignmentCandidates(
    sessionId: string,
    user: ThreadActorUser,
  ): Promise<ThreadAssignmentCandidate[]>;
  getQueueSupervisionSnapshot(): Promise<QueueSupervisionSnapshot>;
  getThreadAssignmentSettingsSnapshot(): Promise<{
    id: number;
    mode: 'manual' | 'claim' | 'round_robin';
    assignmentScope: 'by_phone_access' | 'all_agents';
    allowReassignment: boolean;
    autoAssignOnHuman: boolean;
    stickyAssignment: boolean;
    timezone: string;
    maxOpenThreadsPerUser: number | null;
    updatedAt: Date | string;
    schedule: Array<{
      weekday: 0 | 1 | 2 | 3 | 4 | 5 | 6;
      startTime: string;
      endTime: string;
      isEnabled: boolean;
    }>;
  }>;
  resolveThreadByActor(
    actorExternalId: string,
    objectType: string,
    includeClosed?: boolean,
  ): Promise<ThreadRow>;
  updateThreadControlForAutomation(
    input: ThreadSelectorInput & {
      threadStatus?: string;
      attentionMode?: string;
      threadStage?: string;
      stageControl?: Record<string, unknown>;
    },
  ): Promise<{
    ok: boolean;
    threadStatus: string;
    attentionMode: string;
    threadStage: string;
    stageControl: Record<string, unknown> | null;
    sessionId: string;
    thread: ThreadRow | null;
  }>;
  getThreadRow(sessionId: string): Promise<ThreadRow | null>;
  getThreadIdentity(sessionId: string): Promise<ThreadIdentity | null>;
  getThreadSnapshot(sessionId: string): Promise<ThreadControlSnapshot | null>;
  resolveSessionIdForAutomation(input: ThreadSelectorInput): Promise<string>;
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
  ): Promise<void>;
  invalidateThreadCache(sessionId: string): Promise<void>;
  notifyThreadUpsert(thread: ThreadControlSnapshot): Promise<void>;
}
