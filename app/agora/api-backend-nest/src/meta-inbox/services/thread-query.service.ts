import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma/prisma.service';
import { CacheService } from '../../cache/cache.service';
import { ThreadAssignmentService } from './thread-assignment.service';
import { ThreadSlaSchedulerService } from './thread-sla-scheduler.service';
import { ThreadNotificationService } from './thread-notification.service';
import { ThreadRepository } from '../repositories/thread.repository';
import {
  computeQueueTiming,
  getQueueThresholdsMs,
  projectQueueSlaDeadline,
  isWithinAssignmentSchedule,
} from './thread-schedule-sla.utils';
import type {
  QueueAlertLevel,
  ThreadAssignmentSettings,
} from './thread-schedule-sla.utils';
import type {
  QueueSupervisionSnapshot,
  ThreadRow,
  ThreadIdentity,
  ThreadControlSnapshot,
  ThreadActorUser,
  ThreadSelectorInput,
} from './thread-domain.types';

const CACHE_TTL_THREAD_IDENTITY = 120;
const CACHE_TTL_STAGE_TEMPLATES = 300;
const CACHE_TTL_THREAD_ROW = 60;
const CACHE_TTL_THREAD_SNAPSHOT = 60;

/**
 * Lecturas de threads (row/identity/snapshot/listado) + resolucion de sesion.
 * No muta estado de negocio; upsertThreadRecord es la unica excepcion (persistencia
 * de metadata de mensajeria entrante/saliente, no de control de atencion).
 */
@Injectable()
export class ThreadQueryService {
  constructor(
    private readonly repo: ThreadRepository,
    private readonly cache: CacheService,
    private readonly assignment: ThreadAssignmentService,
    private readonly notification: ThreadNotificationService,
    private readonly slaScheduler: ThreadSlaSchedulerService,
  ) {}

  async listThreads(input: {
    limit?: number;
    offset?: number;
    includeClosed?: boolean;
    statusView?: string;
    objectType?: string;
    attentionMode?: string;
    assignmentView?: string;
    user?: ThreadActorUser;
  }): Promise<ThreadRow[]> {
    const limit = Math.min(Math.max(input.limit ?? 50, 1), 200);
    const offset = Math.max(input.offset ?? 0, 0);
    const { statusView, objectType, attentionMode, assignmentView, user } =
      input;
    const includeClosed = input.includeClosed === true;

    const canBypassVis = user
      ? this.assignment.canBypassVisibility(user)
      : true;

    let statusClause: string;
    if (statusView === 'OPEN') {
      statusClause = "t.thread_status = 'OPEN'";
    } else if (statusView === 'ARCHIVED') {
      statusClause = "t.thread_status = 'ARCHIVED'";
    } else if (statusView === 'CLOSED') {
      statusClause = canBypassVis ? "t.thread_status = 'CLOSED'" : '1=0';
    } else {
      statusClause = includeClosed ? 'true' : "t.thread_status <> 'CLOSED'";
    }

    const objectTypeClause = objectType
      ? `AND t.object_type = '${objectType}'`
      : '';
    const attentionModeClause = attentionMode
      ? `AND t.attention_mode = '${attentionMode}'`
      : '';
    const assignmentSettings = await this.assignment.getSettings();
    const scopeClause = this.assignment.buildAssignmentScopeClause(
      assignmentView,
      user,
      assignmentSettings,
      't',
    );

    const rows = await this.repo.findThreadsList({
      statusClause,
      objectTypeClause,
      attentionModeClause,
      scopeClause,
      limit,
      offset,
    });
    return rows.map((row) =>
      this.hydrateThreadRow(row, assignmentSettings, new Date()),
    );
  }

  async getStageTemplatePaths(stageActual: string): Promise<{
    stage_actual: string;
    caminos: Partial<Record<string, unknown>>[];
  }> {
    const normalizedStage = (stageActual || '').trim();
    if (!normalizedStage) {
      throw new BadRequestException('Debes enviar un stage actual valido');
    }

    const cacheKey = `stage_templates:${normalizedStage}`;
    const cached = await this.cache.get<{
      stage_actual: string;
      caminos: Partial<Record<string, unknown>>[];
    }>(cacheKey);
    if (cached) return cached;

    const rows = await this.repo.findStageTemplatePaths(normalizedStage);

    const result = {
      stage_actual: normalizedStage,
      caminos: rows.map((r) =>
        this.omitEmptyFields(
          this.keysToSnakeCase(r as Record<string, unknown>),
        ),
      ),
    };
    await this.cache.set(cacheKey, result, CACHE_TTL_STAGE_TEMPLATES);
    return result;
  }

  async getThreadRow(sessionId: string): Promise<ThreadRow | null> {
    const cacheKey = `thread:row:${sessionId}`;
    const cached = await this.cache.get<ThreadRow>(cacheKey);
    const assignmentSettings = await this.assignment.getSettings();
    if (cached)
      return this.hydrateThreadRow(cached, assignmentSettings, new Date());

    const rows = await this.repo.findThreadRowBySessionId(sessionId);
    const row = rows[0] || null;
    if (row) await this.cache.set(cacheKey, row, CACHE_TTL_THREAD_ROW);
    return row
      ? this.hydrateThreadRow(row, assignmentSettings, new Date())
      : null;
  }

  async getThreadIdentity(sessionId: string): Promise<ThreadIdentity | null> {
    const cacheKey = `thread:identity:${sessionId}`;
    const cached = await this.cache.get<ThreadIdentity>(cacheKey);
    if (cached) return cached;

    const rows = await this.repo.findThreadIdentityBySessionId(sessionId);

    if (rows[0]) {
      await this.cache.set(cacheKey, rows[0], CACHE_TTL_THREAD_IDENTITY);
      return rows[0];
    }

    const fallback =
      await this.repo.findThreadIdentityFromMessagesBySessionId(sessionId);

    if (fallback[0]) {
      await this.cache.set(cacheKey, fallback[0], CACHE_TTL_THREAD_IDENTITY);
    }
    return fallback[0] || null;
  }

  async getThreadSnapshot(
    sessionId: string,
  ): Promise<ThreadControlSnapshot | null> {
    const cacheKey = `thread:snapshot:${sessionId}`;
    const cached = await this.cache.get<ThreadControlSnapshot>(cacheKey);
    const assignmentSettings = await this.assignment.getSettings();
    if (cached)
      return this.hydrateThreadSnapshot(cached, assignmentSettings, new Date());

    const rows = await this.repo.findThreadSnapshotBySessionId(sessionId);
    const snapshot = rows[0] || null;
    if (snapshot)
      await this.cache.set(cacheKey, snapshot, CACHE_TTL_THREAD_SNAPSHOT);
    return snapshot
      ? this.hydrateThreadSnapshot(snapshot, assignmentSettings, new Date())
      : null;
  }

  async resolveThreadByActor(
    actorExternalId: string,
    objectType: string,
    includeClosed = false,
  ): Promise<ThreadRow> {
    const thread = await this.getPreferredThreadByActor(
      actorExternalId,
      objectType,
      includeClosed,
    );
    if (!thread) {
      throw new NotFoundException(
        `thread_not_found:${objectType}:${actorExternalId}`,
      );
    }
    return thread;
  }

  async getPreferredThreadByActor(
    actorExternalId: string,
    objectType: string,
    includeClosed = false,
  ): Promise<ThreadRow | null> {
    const rows = await this.repo.findPreferredThreadByActor(
      actorExternalId,
      objectType,
      includeClosed,
    );
    const row = rows[0] || null;
    const assignmentSettings = await this.assignment.getSettings();
    return row
      ? this.hydrateThreadRow(row, assignmentSettings, new Date())
      : null;
  }

  async resolveSessionIdForAutomation(
    input: ThreadSelectorInput,
  ): Promise<string> {
    if (input.sessionId) {
      const exists = await this.getThreadIdentity(input.sessionId);
      if (!exists)
        throw new NotFoundException(`session_not_found:${input.sessionId}`);
      return input.sessionId;
    }

    if (!input.actorExternalId || !input.objectType) {
      throw new BadRequestException(
        'Debes enviar sessionId o actorExternalId + objectType',
      );
    }

    const thread = await this.getPreferredThreadByActor(
      input.actorExternalId,
      input.objectType,
      true,
    );
    if (!thread) {
      throw new NotFoundException(
        `thread_not_found:${input.objectType}:${input.actorExternalId}`,
      );
    }

    return thread.sessionId;
  }

  async upsertThreadRecord(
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
    await this.repo.upsertThreadRecord(input, client);
    if (!client) {
      await this.invalidateThreadCache(input.sessionId);
    }
  }

  async invalidateThreadCache(sessionId: string): Promise<void> {
    await Promise.all([
      this.cache.del(`thread:snapshot:${sessionId}`),
      this.cache.del(`thread:row:${sessionId}`),
    ]);
  }

  async handleQueueSlaCrossing(data: {
    sessionId: string;
    level: QueueAlertLevel;
    queueEnteredAtMs: number;
  }): Promise<'notified' | 'rescheduled' | 'skipped'> {
    const snapshot = await this.getThreadSnapshot(data.sessionId);
    if (!snapshot) return 'skipped';
    if (
      String(snapshot.attentionMode || '').toUpperCase() !== 'HUMAN' ||
      snapshot.assignedUserId ||
      !snapshot.queueEnteredAt
    ) {
      return 'skipped';
    }
    const enteredMs = new Date(snapshot.queueEnteredAt).getTime();
    // Otro episodio de cola (re-encolado): ese episodio tiene sus propios jobs.
    if (enteredMs !== data.queueEnteredAtMs) return 'skipped';

    const reached =
      data.level === 'warning'
        ? snapshot.queueAlertLevel === 'warning' ||
          snapshot.queueAlertLevel === 'critical'
        : snapshot.queueAlertLevel === 'critical';

    if (reached) {
      await this.notification.notifyThreadUpsert(snapshot);
      return 'notified';
    }

    // Umbrales alargados después de programar: reprogramar al nuevo instante.
    const settings = await this.assignment.getSettings();
    const { warningMs, criticalMs } = getQueueThresholdsMs(settings);
    const targetMs = data.level === 'warning' ? warningMs : criticalMs;
    const deadline = projectQueueSlaDeadline(
      new Date(enteredMs),
      settings,
      targetMs,
    );
    if (!deadline) return 'skipped';
    await this.slaScheduler.addRescheduleJob(data, deadline);
    return 'rescheduled';
  }

  async getQueueSupervisionSnapshot(): Promise<QueueSupervisionSnapshot> {
    const settings = await this.assignment.getSettings();
    const now = new Date();

    const rows = await this.listThreads({ limit: 200 });
    const queueThreads = rows
      .filter(
        (row) =>
          String(row.attentionMode || '').toUpperCase() === 'HUMAN' &&
          !row.assignedUserId &&
          row.queueEnteredAt,
      )
      .sort(
        (a, b) => (b.queueBusinessAgeMs ?? 0) - (a.queueBusinessAgeMs ?? 0),
      );

    const loadRows = await this.repo.findOpenThreadLoadByUser();
    const loadByUser = new Map(
      loadRows.map((row) => [Number(row.userId), row]),
    );

    const conectados = await this.getConnectedUsers();
    const connectedIds = new Set(conectados.map((u) => u.id));
    const maxOpen = settings.maxOpenThreadsPerUser;
    const isSaturated = (openThreads: number) =>
      maxOpen != null && maxOpen > 0 && openThreads >= maxOpen;

    const agentItems = conectados.map((u) => {
      const openThreads = Number(loadByUser.get(u.id)?.openThreads ?? 0);
      return {
        userId: u.id,
        username: u.username,
        displayName:
          [u.nombre, u.apellido].filter(Boolean).join(' ').trim() || null,
        connected: true,
        openThreads,
        saturated: isSaturated(openThreads),
      };
    });

    for (const [userId, row] of loadByUser) {
      if (connectedIds.has(userId)) continue;
      agentItems.push({
        userId,
        username: row.username || `usuario_${userId}`,
        displayName: row.displayName || null,
        connected: false,
        openThreads: Number(row.openThreads),
        saturated: isSaturated(Number(row.openThreads)),
      });
    }

    const { warningMs, criticalMs } = getQueueThresholdsMs(settings);
    const slaRunningNow = isWithinAssignmentSchedule(settings, now);

    return {
      generatedAt: now,
      slaRunningNow,
      thresholds: {
        warningMinutes: warningMs / 60_000,
        criticalMinutes: criticalMs / 60_000,
      },
      queue: {
        total: queueThreads.length,
        warning: queueThreads.filter((t) => t.queueAlertLevel === 'warning')
          .length,
        critical: queueThreads.filter((t) => t.queueAlertLevel === 'critical')
          .length,
        threads: queueThreads.map((t) => ({
          sessionId: t.sessionId,
          displayName: t.displayName ?? null,
          phone: t.phone ?? null,
          objectType: t.objectType ?? null,
          sourceChannel: t.sourceChannel ?? null,
          threadStage: t.threadStage ?? null,
          queueEnteredAt: t.queueEnteredAt ?? null,
          queueBusinessAgeMs: t.queueBusinessAgeMs ?? 0,
          queueAlertLevel: t.queueAlertLevel ?? null,
          queueSlaRunning: t.queueSlaRunning ?? false,
        })),
      },
      agents: {
        connected: conectados.length,
        saturated: agentItems.filter((a) => a.saturated).length,
        zeroLoad: agentItems.filter((a) => a.connected && a.openThreads === 0)
          .length,
        maxOpenThreadsPerUser: maxOpen,
        items: agentItems,
      },
    };
  }

  getConnectedUsers() {
    return this.assignment.listConnectedUsers();
  }

  hydrateThreadRow(
    thread: ThreadRow,
    settings: ThreadAssignmentSettings,
    now = new Date(),
  ): ThreadRow {
    return { ...thread, ...computeQueueTiming(thread, settings, now) };
  }

  hydrateThreadSnapshot(
    snapshot: ThreadControlSnapshot,
    settings: ThreadAssignmentSettings,
    now = new Date(),
  ): ThreadControlSnapshot {
    return { ...snapshot, ...computeQueueTiming(snapshot, settings, now) };
  }

  private omitEmptyFields<T extends Record<string, unknown>>(
    input: T,
  ): Partial<T> {
    return Object.fromEntries(
      Object.entries(input).filter(
        ([, value]) => value !== null && value !== undefined && value !== '',
      ),
    ) as Partial<T>;
  }

  private keysToSnakeCase(
    input: Record<string, unknown>,
  ): Record<string, unknown> {
    return Object.fromEntries(
      Object.entries(input).map(([k, v]) => [
        k.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`),
        v,
      ]),
    );
  }
}
