import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ThreadAssignmentService } from './thread-assignment.service';
import { ThreadQueryService } from './thread-query.service';
import { ThreadNotificationService } from './thread-notification.service';
import { isWithinAssignmentSchedule } from './thread-schedule-sla.utils';
import { ASSIGNABLE_THREAD_STATUSES } from '../thread-domain.constants';
import type { ThreadAssignmentSettings } from './thread-schedule-sla.utils';
import type {
  ThreadRow,
  ThreadActorUser,
  ThreadAssignmentCandidate,
} from './thread-domain.types';

/**
 * Claim / release / assign manual y automatico (round robin / sticky) de threads.
 * Depende de ThreadQueryService (lectura/cache) y ThreadNotificationService (broadcast);
 * ThreadControlUseCase depende de este para el auto-assign al pasar a modo HUMAN.
 */
@Injectable()
export class ThreadAssignmentUseCase {
  private readonly logger = new Logger(ThreadAssignmentUseCase.name);

  constructor(
    private readonly assignment: ThreadAssignmentService,
    private readonly query: ThreadQueryService,
    private readonly notification: ThreadNotificationService,
  ) {}

  private isMetaInboxDebugEnabled(): boolean {
    return process.env.WS_META_INBOX_DEBUG === 'true';
  }

  private logMetaInboxDebug(
    event:
      | 'claim:start'
      | 'claim:result'
      | 'claim:loaded'
      | 'claim:notify-thread-upsert',
    payload: Record<string, unknown>,
  ): void {
    if (!this.isMetaInboxDebugEnabled()) return;
    this.logger.debug(
      `[DEBUG-metaInboxClaim] ${event} ${JSON.stringify(payload)}`,
    );
  }

  async claimThread(
    sessionId: string,
    user: ThreadActorUser,
  ): Promise<ThreadRow> {
    const thread = await this.query.getThreadRow(sessionId);
    if (!thread) throw new NotFoundException(`session_not_found:${sessionId}`);

    this.logMetaInboxDebug('claim:start', {
      sessionId,
      userId: user.id,
      username: user.username || null,
      currentAssignedUserId: thread.assignedUserId,
      currentThreadStatus: thread.threadStatus,
      currentAttentionMode: thread.attentionMode,
      currentLastMessageAt: thread.lastMessageAt,
      currentLastDirection: thread.lastDirection,
    });

    if (thread.attentionMode !== 'HUMAN') {
      throw new BadRequestException(
        'Solo se pueden tomar threads en modo HUMAN',
      );
    }
    if (
      !(ASSIGNABLE_THREAD_STATUSES as readonly string[]).includes(
        thread.threadStatus,
      )
    ) {
      throw new BadRequestException('Solo se pueden tomar threads OPEN');
    }

    const assignmentSettings = await this.assignment.getSettings();
    if (
      assignmentSettings.mode === 'manual' &&
      !this.assignment.canManageAssignments(user)
    ) {
      throw new ForbiddenException(
        'Este tenant requiere asignacion manual por administrador',
      );
    }

    if (
      assignmentSettings.maxOpenThreadsPerUser &&
      assignmentSettings.maxOpenThreadsPerUser > 0
    ) {
      const withinCapacity = await this.assignment.userCanReceiveMoreThreads(
        user.id,
        assignmentSettings.maxOpenThreadsPerUser,
      );
      if (!withinCapacity) {
        throw new BadRequestException('assignee_max_open_threads_reached');
      }
    }

    const recipientPhone = this.assignment.extractThreadRecipientPhone(thread);
    const canBypassScope = this.assignment.canBypassPhoneScope(user);
    if (
      assignmentSettings.assignmentScope === 'by_phone_access' &&
      !canBypassScope &&
      recipientPhone
    ) {
      const hasPhoneAccess = await this.assignment.hasPhoneAccess(
        user.id,
        recipientPhone,
      );
      if (!hasPhoneAccess) {
        throw new BadRequestException(
          'No tienes acceso al numero de WhatsApp de este thread',
        );
      }
    }

    const result = await this.assignment.executeClaimInTransaction(
      sessionId,
      {
        id: user.id,
        username: user.username || '',
        nombre: null,
        apellido: null,
      },
      assignmentSettings,
    );

    this.logMetaInboxDebug('claim:result', {
      sessionId,
      userId: user.id,
      outcome: result.outcome,
    });

    if (result.outcome === 'already_assigned') {
      throw new ConflictException('thread_already_claimed');
    }
    if (result.outcome === 'capacity_reached') {
      throw new BadRequestException('assignee_max_open_threads_reached');
    }
    if (result.outcome === 'phone_scope_denied') {
      throw new BadRequestException(
        'No tienes acceso al numero de WhatsApp de este thread',
      );
    }
    if (result.outcome === 'state_changed') {
      throw new ConflictException('thread_assignment_changed');
    }
    if (result.outcome === 'not_found') {
      throw new NotFoundException(`session_not_found:${sessionId}`);
    }

    if (result.outcome === 'assigned') {
      await this.query.invalidateThreadCache(sessionId);
    }

    const claimed = await this.query.getThreadRow(sessionId);
    if (!claimed) {
      throw new InternalServerErrorException(
        `thread_claim_failed:${sessionId}`,
      );
    }

    this.logMetaInboxDebug('claim:loaded', {
      sessionId,
      userId: user.id,
      assignedUserId: claimed.assignedUserId,
      assignedUsername: claimed.assignedUsername,
      threadStatus: claimed.threadStatus,
      attentionMode: claimed.attentionMode,
      lastMessageAt: claimed.lastMessageAt,
      lastDirection: claimed.lastDirection,
    });

    if (result.outcome === 'assigned') {
      this.logMetaInboxDebug('claim:notify-thread-upsert', {
        sessionId,
        userId: user.id,
        assignedUserId: claimed.assignedUserId,
        threadStatus: claimed.threadStatus,
        attentionMode: claimed.attentionMode,
      });
      await this.notification.notifyThreadUpsert(
        this.notification.toThreadSnapshot(claimed),
      );
    }

    return claimed;
  }

  async releaseThread(
    sessionId: string,
    user: ThreadActorUser,
  ): Promise<ThreadRow> {
    const assignmentSettings = await this.assignment.getSettings();
    const thread = await this.query.getThreadRow(sessionId);
    if (!thread) throw new NotFoundException(`session_not_found:${sessionId}`);
    if (thread.attentionMode !== 'HUMAN') {
      throw new BadRequestException(
        'Solo se pueden liberar threads en modo HUMAN',
      );
    }
    if (
      !(ASSIGNABLE_THREAD_STATUSES as readonly string[]).includes(
        thread.threadStatus,
      )
    ) {
      throw new BadRequestException('Solo se pueden liberar threads OPEN');
    }
    if (!thread.assignedUserId) {
      throw new BadRequestException('thread_not_assigned');
    }

    const canManage = this.assignment.canManageAssignments(user);
    if (!canManage && thread.assignedUserId !== user.id) {
      throw new ForbiddenException(
        'No puedes liberar un thread asignado a otro usuario',
      );
    }
    if (!assignmentSettings.allowReassignment) {
      throw new ForbiddenException(
        'La politica del tenant no permite liberar o reasignar threads',
      );
    }

    const result = await this.assignment.executeRelease(
      sessionId,
      thread.assignedUserId,
      user,
    );

    if (result.outcome === 'not_found') {
      throw new NotFoundException(`session_not_found:${sessionId}`);
    }
    if (result.outcome === 'state_changed') {
      throw new ConflictException('thread_assignment_changed');
    }

    await this.query.invalidateThreadCache(sessionId);

    const released = await this.query.getThreadRow(sessionId);
    if (!released) {
      throw new InternalServerErrorException(
        `thread_release_failed:${sessionId}`,
      );
    }

    await this.notification.notifyThreadRowUpsert(released);

    return released;
  }

  async assignThread(
    sessionId: string,
    assigneeUserId: number,
    user: ThreadActorUser,
  ): Promise<ThreadRow> {
    if (!this.assignment.canManageAssignments(user)) {
      throw new ForbiddenException(
        'No tienes permisos para reasignar threads manualmente',
      );
    }

    if (!Number.isFinite(assigneeUserId) || assigneeUserId < 1) {
      throw new BadRequestException('invalid_assignee_user_id');
    }

    const assignmentSettings = await this.assignment.getSettings();
    const thread = await this.query.getThreadRow(sessionId);
    if (!thread) throw new NotFoundException(`session_not_found:${sessionId}`);
    if (thread.attentionMode !== 'HUMAN') {
      throw new BadRequestException(
        'Solo se pueden asignar threads en modo HUMAN',
      );
    }
    if (
      !(ASSIGNABLE_THREAD_STATUSES as readonly string[]).includes(
        thread.threadStatus,
      )
    ) {
      throw new BadRequestException('Solo se pueden asignar threads OPEN');
    }
    if (
      thread.assignedUserId &&
      thread.assignedUserId !== assigneeUserId &&
      !assignmentSettings.allowReassignment
    ) {
      throw new ForbiddenException(
        'La politica del tenant no permite reasignar threads ya tomados',
      );
    }

    const assignee =
      await this.assignment.getAssignableUserById(assigneeUserId);
    if (!assignee) {
      throw new BadRequestException('assignee_user_not_found');
    }

    if (
      assignmentSettings.maxOpenThreadsPerUser &&
      assignmentSettings.maxOpenThreadsPerUser > 0 &&
      assignee.id !== thread.assignedUserId
    ) {
      const withinCapacity = await this.assignment.userCanReceiveMoreThreads(
        assignee.id,
        assignmentSettings.maxOpenThreadsPerUser,
      );
      if (!withinCapacity) {
        throw new BadRequestException('assignee_max_open_threads_reached');
      }
    }

    const recipientPhone = this.assignment.extractThreadRecipientPhone(thread);
    if (
      assignmentSettings.assignmentScope === 'by_phone_access' &&
      recipientPhone
    ) {
      const hasPhoneAccess = await this.assignment.hasPhoneAccess(
        assignee.id,
        recipientPhone,
      );
      if (!hasPhoneAccess) {
        throw new BadRequestException(
          'El usuario destino no tiene acceso al numero de WhatsApp de este thread',
        );
      }
    }

    const result = await this.assignment.executeManualAssignInTransaction(
      sessionId,
      assignee.id,
      assignmentSettings,
      user,
    );

    if (result.outcome === 'assignee_not_found') {
      throw new BadRequestException('assignee_user_not_found');
    }
    if (result.outcome === 'capacity_reached') {
      throw new BadRequestException('assignee_max_open_threads_reached');
    }
    if (result.outcome === 'phone_scope_denied') {
      throw new BadRequestException(
        'El usuario destino no tiene acceso al numero de WhatsApp de este thread',
      );
    }
    if (result.outcome === 'reassignment_forbidden') {
      throw new ForbiddenException(
        'La politica del tenant no permite reasignar threads ya tomados',
      );
    }
    if (result.outcome === 'state_changed') {
      throw new ConflictException('thread_assignment_changed');
    }
    if (result.outcome === 'not_found') {
      throw new NotFoundException(`session_not_found:${sessionId}`);
    }

    if (result.outcome === 'assigned') {
      await this.query.invalidateThreadCache(sessionId);
    }

    const assigned = await this.query.getThreadRow(sessionId);
    if (!assigned) {
      throw new InternalServerErrorException(
        `thread_assign_failed:${sessionId}`,
      );
    }

    if (result.outcome === 'assigned') {
      await this.notification.notifyThreadRowUpsert(assigned);
    }

    return assigned;
  }

  async listAssignmentCandidates(
    sessionId: string,
    user: ThreadActorUser,
  ): Promise<ThreadAssignmentCandidate[]> {
    if (!this.assignment.canManageAssignments(user)) {
      throw new ForbiddenException(
        'No tienes permisos para listar candidatos de asignacion',
      );
    }

    const thread = await this.query.getThreadRow(sessionId);
    if (!thread) throw new NotFoundException(`session_not_found:${sessionId}`);

    const assignmentSettings = await this.assignment.getSettings();
    const candidates = await this.assignment.listAutoAssignmentCandidates(
      thread,
      assignmentSettings,
    );
    return candidates.map((candidate) => ({
      id: candidate.id,
      username: candidate.username,
      displayName:
        [candidate.nombre, candidate.apellido]
          .filter(Boolean)
          .join(' ')
          .trim() || null,
    }));
  }

  getThreadAssignmentSettingsSnapshot(): Promise<ThreadAssignmentSettings> {
    return this.assignment.getSettings();
  }

  async maybeAutoAssignThread(sessionId: string): Promise<ThreadRow | null> {
    const thread = await this.query.getThreadRow(sessionId);
    if (!thread) return null;
    if (thread.attentionMode !== 'HUMAN' || thread.assignedUserId)
      return thread;

    const assignmentSettings = await this.assignment.getSettings();
    if (
      assignmentSettings.mode !== 'round_robin' ||
      !assignmentSettings.autoAssignOnHuman
    ) {
      return thread;
    }
    if (!isWithinAssignmentSchedule(assignmentSettings)) {
      return thread;
    }

    const candidates = await this.assignment.listAutoAssignmentCandidates(
      thread,
      assignmentSettings,
    );
    if (candidates.length === 0) return thread;

    const assignmentDecision =
      await this.assignment.executeAutoAssignInTransaction(
        sessionId,
        candidates,
        assignmentSettings,
      );
    if (!assignmentDecision) {
      return this.query.getThreadRow(sessionId);
    }

    await this.query.invalidateThreadCache(sessionId);
    return this.query.getThreadRow(sessionId);
  }
}
