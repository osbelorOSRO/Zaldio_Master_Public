import { Injectable } from '@nestjs/common';
import { CacheService } from '../../cache/cache.service';
import {
  SessionsService,
  UsuarioDisponible,
} from '../../accesos/sessions/sessions.service';
import { ThreadAssignmentRepository } from '../repositories/thread-assignment.repository';
import { ThreadEventService } from './thread-event.service';
import type { ThreadActorUser, ThreadRow } from './thread.service';
import type {
  ThreadAssignmentSettings,
  ThreadAssignmentMode,
  ThreadAssignmentScope,
} from './thread-schedule-sla.utils';

const CACHE_TTL_ASSIGNMENT_SETTINGS = 60;
const DEFAULT_QUEUE_WARNING_MINUTES = 10;
const DEFAULT_QUEUE_CRITICAL_MINUTES = 30;

@Injectable()
export class ThreadAssignmentService {
  constructor(
    private readonly repo: ThreadAssignmentRepository,
    private readonly cache: CacheService,
    private readonly sessionsService: SessionsService,
    private readonly threadEvent: ThreadEventService,
  ) {}

  // ─── Settings ────────────────────────────────────────────────────────────────

  async getSettings(): Promise<ThreadAssignmentSettings> {
    const cacheKey = 'thread:assignment-settings';
    const cached = await this.cache.get<ThreadAssignmentSettings>(cacheKey);
    if (cached) return cached;

    const rows = await this.repo.findSettingsRow();
    const scheduleRows = await this.repo.findScheduleRows();

    const base =
      rows[0] ??
      ({
        id: 1,
        mode: 'round_robin' as ThreadAssignmentMode,
        assignmentScope: 'by_phone_access' as ThreadAssignmentScope,
        allowReassignment: true,
        autoAssignOnHuman: true,
        stickyAssignment: false,
        timezone: 'America/Santiago',
        maxOpenThreadsPerUser: null,
        queueWarningMinutes: DEFAULT_QUEUE_WARNING_MINUTES,
        queueCriticalMinutes: DEFAULT_QUEUE_CRITICAL_MINUTES,
        updatedAt: new Date(),
      } satisfies Omit<ThreadAssignmentSettings, 'schedule'>);

    const normalizedSettings: ThreadAssignmentSettings = {
      ...base,
      schedule: scheduleRows.map((row) => ({
        weekday: row.weekday,
        startTime: row.startTime,
        endTime: row.endTime,
        isEnabled: row.isEnabled,
      })),
    };

    await this.cache.set(
      cacheKey,
      normalizedSettings,
      CACHE_TTL_ASSIGNMENT_SETTINGS,
    );
    return normalizedSettings;
  }

  // ─── Permission helpers ───────────────────────────────────────────────────────

  canBypassVisibility(user: ThreadActorUser): boolean {
    return Array.isArray(user?.permisos)
      ? user.permisos.includes('metricas_supervision')
      : false;
  }

  canBypassPhoneScope(user: ThreadActorUser): boolean {
    return Array.isArray(user?.permisos)
      ? user.permisos.includes('supervision_threads')
      : false;
  }

  canManageAssignments(user: ThreadActorUser): boolean {
    return this.canBypassPhoneScope(user);
  }

  // ─── Scope / query helpers ────────────────────────────────────────────────────

  buildAssignmentScopeClause(
    assignmentView?: string,
    user?: ThreadActorUser,
    assignmentSettings?: ThreadAssignmentSettings,
    tableAlias = 't',
  ): string {
    if (!user?.id) return '';

    const canBypassVis = this.canBypassVisibility(user);
    const usePhoneScope = assignmentSettings?.assignmentScope !== 'all_agents';
    const normalizedView = String(assignmentView || 'ALL').toUpperCase();
    const accessibleUnassigned = `(${tableAlias}.assigned_user_id IS NULL AND EXISTS (
      SELECT 1
      FROM user_phone_access upa
      WHERE upa.user_id = ${Number(user.id)}
        AND upa.phone = COALESCE(${tableAlias}.metadata->'wa'->>'recipientPhone', '')
    ))`;

    if (canBypassVis) {
      if (normalizedView === 'MINE') {
        return `AND ${tableAlias}.assigned_user_id = ${Number(user.id)}`;
      }
      if (normalizedView === 'UNASSIGNED') {
        return `AND ${tableAlias}.assigned_user_id IS NULL`;
      }
      return '';
    }

    if (normalizedView === 'MINE') {
      return `AND ${tableAlias}.assigned_user_id = ${Number(user.id)}`;
    }

    if (normalizedView === 'UNASSIGNED') {
      return usePhoneScope
        ? `AND ${accessibleUnassigned}`
        : `AND ${tableAlias}.assigned_user_id IS NULL`;
    }

    return usePhoneScope
      ? `AND (${tableAlias}.assigned_user_id = ${Number(user.id)} OR ${accessibleUnassigned})`
      : `AND (${tableAlias}.assigned_user_id = ${Number(user.id)} OR ${tableAlias}.assigned_user_id IS NULL)`;
  }

  extractThreadRecipientPhone(
    thread: Pick<ThreadRow, 'metadata'>,
  ): string | null {
    if (!thread?.metadata || typeof thread.metadata !== 'object') return null;
    const metadata = thread.metadata as Record<string, unknown>;
    const wa =
      metadata['wa'] && typeof metadata['wa'] === 'object'
        ? (metadata['wa'] as Record<string, unknown>)
        : null;
    const phone = wa?.['recipientPhone'];
    return typeof phone === 'string' && phone.trim() ? phone.trim() : null;
  }

  buildAssignmentScopeKey(
    thread: Pick<ThreadRow, 'objectType' | 'metadata'>,
  ): string {
    if (String(thread.objectType || '').toUpperCase() === 'WHATSAPP') {
      const recipientPhone = this.extractThreadRecipientPhone(thread);
      if (recipientPhone) return `whatsapp:${recipientPhone}`;
    }
    return 'non_whatsapp';
  }

  // ─── Access checks ────────────────────────────────────────────────────────────

  hasPhoneAccess(userId: number, phone: string): Promise<boolean> {
    return this.repo.hasPhoneAccess(userId, phone);
  }

  getAssignableUserById(userId: number): Promise<UsuarioDisponible | null> {
    return this.repo.findAssignableUserById(
      userId,
    ) as Promise<UsuarioDisponible | null>;
  }

  userCanReceiveMoreThreads(
    userId: number,
    maxOpenThreads: number,
  ): Promise<boolean> {
    return this.repo
      .countOpenThreadsForUser(userId)
      .then((total) => total < maxOpenThreads);
  }

  async filterUsersWithinCapacity(
    users: UsuarioDisponible[],
    maxOpenThreads: number,
  ): Promise<UsuarioDisponible[]> {
    return this.filterUsersWithinCapacityUsingClient(
      users,
      maxOpenThreads,
      this.repo,
    );
  }

  async filterUsersWithinCapacityUsingClient(
    users: UsuarioDisponible[],
    maxOpenThreads: number,
    client: {
      countOpenThreadsForUsers: (
        userIds: number[],
        tx?: unknown,
      ) => Promise<Array<{ userId: number; total: number }>>;
    },
    tx?: unknown,
  ): Promise<UsuarioDisponible[]> {
    if (users.length === 0) return users;
    const rows = await client.countOpenThreadsForUsers(
      users.map((u) => u.id),
      tx,
    );
    const totals = new Map(rows.map((r) => [r.userId, r.total]));
    return users.filter((u) => (totals.get(u.id) ?? 0) < maxOpenThreads);
  }

  // ─── Candidate listing ────────────────────────────────────────────────────────

  async listAutoAssignmentCandidates(
    thread: Pick<ThreadRow, 'objectType' | 'metadata'>,
    settings: ThreadAssignmentSettings,
  ): Promise<UsuarioDisponible[]> {
    const disponibles = await this.sessionsService.listarUsuariosDisponibles();
    if (disponibles.length === 0) return [];

    let candidates = disponibles.sort((a, b) => a.id - b.id);

    if (
      String(thread.objectType || '').toUpperCase() === 'WHATSAPP' &&
      settings.assignmentScope === 'by_phone_access'
    ) {
      const recipientPhone = this.extractThreadRecipientPhone(thread);
      if (!recipientPhone) return [];

      const ids = candidates.map((u) => u.id);
      const rows = await this.repo.findPhoneAccessUserIds(recipientPhone, ids);
      const allowed = new Set(rows.map((r) => r.userId));
      candidates = candidates.filter((u) => allowed.has(u.id));
    }

    if (settings.maxOpenThreadsPerUser && settings.maxOpenThreadsPerUser > 0) {
      candidates = await this.filterUsersWithinCapacity(
        candidates,
        settings.maxOpenThreadsPerUser,
      );
    }

    return candidates;
  }

  listConnectedUsers(): Promise<UsuarioDisponible[]> {
    return this.sessionsService.listarUsuariosDisponibles();
  }

  async executeAutoAssignInTransaction(
    sessionId: string,
    candidates: UsuarioDisponible[],
    settings: ThreadAssignmentSettings,
  ): Promise<{
    assignee: UsuarioDisponible;
    assignmentSource: string;
  } | null> {
    return this.repo.runInTransaction(async (tx) => {
      const current = await this.repo.lockThreadForAssignment(sessionId, tx);
      if (!current) return null;
      if (
        current.attentionMode !== 'HUMAN' ||
        current.assignedUserId != null ||
        current.threadStatus !== 'OPEN'
      ) {
        return null;
      }

      let eligible = candidates;
      if (
        settings.maxOpenThreadsPerUser &&
        settings.maxOpenThreadsPerUser > 0
      ) {
        eligible = await this.filterUsersWithinCapacityUsingClient(
          eligible,
          settings.maxOpenThreadsPerUser,
          this.repo,
          tx,
        );
      }
      if (eligible.length === 0) return null;

      let assignee = eligible[0];
      let assignmentSource = 'auto_single';
      if (settings.stickyAssignment) {
        const stickyCandidate = this.pickStickyCandidate(current, eligible);
        if (stickyCandidate) {
          assignee = stickyCandidate;
          assignmentSource = 'auto_sticky';
        }
      }
      if (assignmentSource !== 'auto_sticky' && eligible.length > 1) {
        assignee = await this.pickRoundRobinCandidateUsingClient(
          this.buildAssignmentScopeKey(current),
          eligible,
          {
            findRoundRobinCursor: (scopeKey, innerTx) =>
              this.repo.findRoundRobinCursor(scopeKey, innerTx as any),
            upsertRoundRobinCursor: (scopeKey, userId, innerTx) =>
              this.repo.upsertRoundRobinCursor(
                scopeKey,
                userId,
                innerTx as any,
              ),
          },
          tx,
        );
        assignmentSource = 'auto_round_robin';
      }

      const updatedRows = await this.repo.executeAutoAssign(
        sessionId,
        assignee.id,
        assignmentSource,
        tx,
      );
      if (updatedRows.length === 0) {
        return null;
      }

      const updated = updatedRows[0];
      await this.threadEvent.recordThreadEvent(
        {
          sessionId: current.sessionId,
          threadId: updated.threadId,
          actorExternalId: current.actorExternalId,
          objectType: current.objectType,
          eventType: 'THREAD_ASSIGNED',
          eventSource: 'SYSTEM',
          toValue: String(assignee.id),
          userId: String(assignee.id),
          username: assignee.username,
          sourceChannel: current.sourceChannel,
          metadata: {
            assignmentSource,
            queueEnteredAt: updated.queueEnteredAt,
            recipientPhone: this.extractThreadRecipientPhone(current),
          },
          dedupeKey: `THREAD_ASSIGNED:${current.sessionId}:${assignmentSource}:${assignee.id}:${updated.assignedAt?.toISOString() ?? 'pending'}`,
        },
        tx,
      );

      return { assignee, assignmentSource };
    });
  }

  async executeClaimInTransaction(
    sessionId: string,
    user: UsuarioDisponible,
    settings: ThreadAssignmentSettings,
  ): Promise<
    | { outcome: 'assigned' }
    | { outcome: 'noop_same_assignee' }
    | { outcome: 'already_assigned' }
    | { outcome: 'capacity_reached' }
    | { outcome: 'phone_scope_denied' }
    | { outcome: 'state_changed' }
    | { outcome: 'not_found' }
  > {
    return this.repo.runInTransaction(async (tx) => {
      const current = await this.repo.lockThreadForAssignment(sessionId, tx);
      if (!current) return { outcome: 'not_found' } as const;
      if (
        current.attentionMode !== 'HUMAN' ||
        current.threadStatus !== 'OPEN'
      ) {
        return { outcome: 'state_changed' } as const;
      }
      if (current.assignedUserId === user.id) {
        return { outcome: 'noop_same_assignee' } as const;
      }
      if (current.assignedUserId != null) {
        return { outcome: 'already_assigned' } as const;
      }

      if (
        settings.maxOpenThreadsPerUser &&
        settings.maxOpenThreadsPerUser > 0
      ) {
        const openCount = await this.repo.countOpenThreadsForUser(user.id, tx);
        if (openCount >= settings.maxOpenThreadsPerUser) {
          return { outcome: 'capacity_reached' } as const;
        }
      }

      if (settings.assignmentScope === 'by_phone_access') {
        const recipientPhone = this.extractThreadRecipientPhone(current);
        if (recipientPhone) {
          const hasPhoneAccess = await this.repo.hasPhoneAccessUsingClient(
            user.id,
            recipientPhone,
            tx,
          );
          if (!hasPhoneAccess) {
            return { outcome: 'phone_scope_denied' } as const;
          }
        }
      }

      const updatedRows = await this.repo.executeClaim(sessionId, user.id, tx);
      if (updatedRows.length === 0) {
        return { outcome: 'state_changed' } as const;
      }

      const updated = updatedRows[0];
      await this.threadEvent.recordThreadEvent(
        {
          sessionId: current.sessionId,
          threadId: updated.threadId,
          actorExternalId: current.actorExternalId,
          objectType: current.objectType,
          eventType: 'THREAD_ASSIGNED',
          eventSource: 'HUMAN',
          fromValue: current.assignedUserId
            ? String(current.assignedUserId)
            : null,
          toValue: String(user.id),
          userId: String(user.id),
          username: user.username || null,
          sourceChannel: current.sourceChannel,
          metadata: {
            assignmentSource: 'claim',
            queueEnteredAt: updated.queueEnteredAt,
            recipientPhone: this.extractThreadRecipientPhone(current),
          },
          dedupeKey: `THREAD_ASSIGNED:${current.sessionId}:${user.id}:${updated.assignedAt?.toISOString() ?? 'pending'}`,
        },
        tx,
      );

      return { outcome: 'assigned' } as const;
    });
  }

  async executeManualAssignInTransaction(
    sessionId: string,
    assigneeUserId: number,
    settings: ThreadAssignmentSettings,
    actingUser: ThreadActorUser,
  ): Promise<
    | { outcome: 'assigned'; assignee: UsuarioDisponible }
    | { outcome: 'noop_same_assignee'; assignee: UsuarioDisponible }
    | { outcome: 'assignee_not_found' }
    | { outcome: 'capacity_reached' }
    | { outcome: 'phone_scope_denied' }
    | { outcome: 'reassignment_forbidden' }
    | { outcome: 'state_changed' }
    | { outcome: 'not_found' }
  > {
    return this.repo.runInTransaction(async (tx) => {
      const current = await this.repo.lockThreadForAssignment(sessionId, tx);
      if (!current) return { outcome: 'not_found' } as const;
      if (
        current.attentionMode !== 'HUMAN' ||
        current.threadStatus !== 'OPEN'
      ) {
        return { outcome: 'state_changed' } as const;
      }

      const assignee = await this.repo.findAssignableUserByIdUsingClient(
        assigneeUserId,
        tx,
      );
      if (!assignee) {
        return { outcome: 'assignee_not_found' } as const;
      }

      if (current.assignedUserId === assignee.id) {
        return { outcome: 'noop_same_assignee', assignee } as const;
      }
      if (
        current.assignedUserId != null &&
        current.assignedUserId !== assignee.id &&
        !settings.allowReassignment
      ) {
        return { outcome: 'reassignment_forbidden' } as const;
      }

      if (
        settings.maxOpenThreadsPerUser &&
        settings.maxOpenThreadsPerUser > 0
      ) {
        const openCount = await this.repo.countOpenThreadsForUser(
          assignee.id,
          tx,
        );
        if (openCount >= settings.maxOpenThreadsPerUser) {
          return { outcome: 'capacity_reached' } as const;
        }
      }

      if (settings.assignmentScope === 'by_phone_access') {
        const recipientPhone = this.extractThreadRecipientPhone(current);
        if (recipientPhone) {
          const hasPhoneAccess = await this.repo.hasPhoneAccessUsingClient(
            assignee.id,
            recipientPhone,
            tx,
          );
          if (!hasPhoneAccess) {
            return { outcome: 'phone_scope_denied' } as const;
          }
        }
      }

      const updatedRows = await this.repo.executeManualAssign(
        sessionId,
        assignee.id,
        tx,
      );
      if (updatedRows.length === 0) {
        return { outcome: 'state_changed' } as const;
      }

      const updated = updatedRows[0];
      await this.threadEvent.recordThreadEvent(
        {
          sessionId: current.sessionId,
          threadId: updated.threadId,
          actorExternalId: current.actorExternalId,
          objectType: current.objectType,
          eventType: 'THREAD_ASSIGNED',
          eventSource: 'HUMAN',
          fromValue: current.assignedUserId
            ? String(current.assignedUserId)
            : null,
          toValue: String(assignee.id),
          userId: String(actingUser.id),
          username: actingUser.username || null,
          sourceChannel: current.sourceChannel,
          metadata: {
            assignmentSource: 'manual',
            assignedByUserId: actingUser.id,
            assignedUsername: assignee.username,
            recipientPhone: this.extractThreadRecipientPhone(current),
          },
          dedupeKey: `THREAD_ASSIGNED:${current.sessionId}:manual:${assignee.id}:${updated.assignedAt?.toISOString() ?? 'pending'}`,
        },
        tx,
      );

      return { outcome: 'assigned', assignee } as const;
    });
  }

  // ─── Auto-assign algorithm ────────────────────────────────────────────────────

  async pickRoundRobinCandidate(
    scopeKey: string,
    candidates: UsuarioDisponible[],
  ): Promise<UsuarioDisponible> {
    return this.pickRoundRobinCandidateUsingClient(
      scopeKey,
      candidates,
      this.repo,
    );
  }

  async pickRoundRobinCandidateUsingClient(
    scopeKey: string,
    candidates: UsuarioDisponible[],
    client: {
      findRoundRobinCursor: (
        scopeKey: string,
        tx?: unknown,
      ) => Promise<number | null>;
      upsertRoundRobinCursor: (
        scopeKey: string,
        userId: number,
        tx?: unknown,
      ) => Promise<void>;
    },
    tx?: unknown,
  ): Promise<UsuarioDisponible> {
    const lastUserId = await client.findRoundRobinCursor(scopeKey, tx);

    const sorted = [...candidates].sort((a, b) => a.id - b.id);
    const next = sorted.find((c) => c.id > (lastUserId ?? -1)) ?? sorted[0];

    await client.upsertRoundRobinCursor(scopeKey, next.id, tx);

    return next;
  }

  pickStickyCandidate(
    thread: Pick<ThreadRow, 'lastAssignedUserId'>,
    candidates: UsuarioDisponible[],
  ): UsuarioDisponible | null {
    if (!thread.lastAssignedUserId) return null;
    return candidates.find((c) => c.id === thread.lastAssignedUserId) ?? null;
  }

  // ─── Direct repository helpers ────────────────────────────────────────────────

  executeAutoAssign(
    sessionId: string,
    userId: number,
    assignmentSource: string,
  ): Promise<Array<{ threadId: string }>> {
    return this.repo.executeAutoAssign(sessionId, userId, assignmentSource);
  }

  executeManualAssign(
    sessionId: string,
    userId: number,
  ): Promise<Array<{ threadId: string }>> {
    return this.repo.executeManualAssign(sessionId, userId);
  }

  executeClaim(
    sessionId: string,
    userId: number,
  ): Promise<Array<{ threadId: string }>> {
    return this.repo.executeClaim(sessionId, userId);
  }

  executeRelease(
    sessionId: string,
    currentAssigneeId: number,
    user: ThreadActorUser,
  ): Promise<
    | { outcome: 'released' }
    | { outcome: 'state_changed' }
    | { outcome: 'not_found' }
  > {
    return this.repo.runInTransaction(async (tx) => {
      const current = await this.repo.lockThreadForAssignment(sessionId, tx);
      if (!current) return { outcome: 'not_found' } as const;
      if (
        current.attentionMode !== 'HUMAN' ||
        current.threadStatus !== 'OPEN' ||
        current.assignedUserId !== currentAssigneeId
      ) {
        return { outcome: 'state_changed' } as const;
      }

      const updatedRows = await this.repo.executeRelease(
        sessionId,
        currentAssigneeId,
        tx,
      );
      if (updatedRows.length === 0) {
        return { outcome: 'state_changed' } as const;
      }

      const updated = updatedRows[0];
      await this.threadEvent.recordThreadEvent(
        {
          sessionId: current.sessionId,
          threadId: updated.threadId,
          actorExternalId: current.actorExternalId,
          objectType: current.objectType,
          eventType: 'THREAD_UNASSIGNED',
          eventSource: 'HUMAN',
          fromValue: String(currentAssigneeId),
          toValue: null,
          userId: String(user.id),
          username: user.username || null,
          sourceChannel: current.sourceChannel,
          metadata: {
            releasedByUserId: user.id,
            previousAssignedUserId: currentAssigneeId,
            recipientPhone: this.extractThreadRecipientPhone(current),
          },
          dedupeKey: `THREAD_UNASSIGNED:${current.sessionId}:${currentAssigneeId}:${updated.queueEnteredAt?.toISOString() ?? 'pending'}`,
        },
        tx,
      );

      return { outcome: 'released' } as const;
    });
  }
}
