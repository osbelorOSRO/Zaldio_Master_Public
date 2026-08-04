import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma/prisma.service';
import type {
  ThreadAssignmentMode,
  ThreadAssignmentScope,
} from '../services/thread-schedule-sla.utils';

export type AssignmentSettingsRow = {
  id: number;
  mode: ThreadAssignmentMode;
  assignmentScope: ThreadAssignmentScope;
  allowReassignment: boolean;
  autoAssignOnHuman: boolean;
  stickyAssignment: boolean;
  timezone: string;
  maxOpenThreadsPerUser: number | null;
  queueWarningMinutes: number;
  queueCriticalMinutes: number;
  updatedAt: Date | string;
};

export type AssignmentScheduleRow = {
  weekday: 0 | 1 | 2 | 3 | 4 | 5 | 6;
  startTime: string;
  endTime: string;
  isEnabled: boolean;
};

export type AssignableUserRow = {
  id: number;
  username: string;
  nombre: string | null;
  apellido: string | null;
};

export type ThreadAssignmentMutationRow = {
  threadId: string;
  assignedAt: Date | null;
  queueEnteredAt: Date | null;
};

export type LockedThreadAssignmentRow = {
  threadId: string;
  sessionId: string;
  actorExternalId: string;
  objectType: string;
  sourceChannel: string | null;
  attentionMode: string;
  assignedUserId: number | null;
  threadStatus: string;
  metadata: unknown;
  lastAssignedUserId: number | null;
};

/** Acceso SQL a settings/schedule de asignacion, cursor round-robin y mutaciones de asignacion sobre threads. */
@Injectable()
export class ThreadAssignmentRepository {
  constructor(private readonly prisma: PrismaService) {}

  runInTransaction<T>(
    fn: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    return this.prisma.$transaction(fn);
  }

  findSettingsRow(): Promise<AssignmentSettingsRow[]> {
    return this.prisma.$queryRawUnsafe<AssignmentSettingsRow[]>(
      `SELECT
        id,
        mode,
        assignment_scope AS "assignmentScope",
        allow_reassignment AS "allowReassignment",
        auto_assign_on_human AS "autoAssignOnHuman",
        sticky_assignment AS "stickyAssignment",
        timezone,
        max_open_threads_per_user AS "maxOpenThreadsPerUser",
        queue_warning_minutes AS "queueWarningMinutes",
        queue_critical_minutes AS "queueCriticalMinutes",
        updated_at AS "updatedAt"
       FROM thread_assignment_settings
       WHERE id = 1
       LIMIT 1`,
    );
  }

  findScheduleRows(): Promise<AssignmentScheduleRow[]> {
    return this.prisma.$queryRawUnsafe<AssignmentScheduleRow[]>(
      `SELECT
        weekday,
        to_char(start_time, 'HH24:MI') AS "startTime",
        to_char(end_time, 'HH24:MI') AS "endTime",
        is_enabled AS "isEnabled"
       FROM thread_assignment_schedule
       ORDER BY weekday ASC, start_time ASC`,
    );
  }

  async hasPhoneAccess(userId: number, phone: string): Promise<boolean> {
    return this.hasPhoneAccessUsingClient(userId, phone, this.prisma);
  }

  async hasPhoneAccessUsingClient(
    userId: number,
    phone: string,
    client: PrismaService | Prisma.TransactionClient,
  ): Promise<boolean> {
    const rows = await client.$queryRawUnsafe<Array<{ userId: number }>>(
      `SELECT user_id AS "userId"
       FROM user_phone_access
       WHERE phone = $1
         AND user_id = $2
       LIMIT 1`,
      phone,
      userId,
    );
    return rows.length > 0;
  }

  async findAssignableUserById(
    userId: number,
  ): Promise<AssignableUserRow | null> {
    return this.findAssignableUserByIdUsingClient(userId, this.prisma);
  }

  async findAssignableUserByIdUsingClient(
    userId: number,
    client: PrismaService | Prisma.TransactionClient,
  ): Promise<AssignableUserRow | null> {
    const rows = await client.$queryRawUnsafe<AssignableUserRow[]>(
      `SELECT id, username, nombre, apellido
       FROM usuarios
       WHERE id = $1
         AND COALESCE(cancelado, false) = false
       LIMIT 1`,
      userId,
    );
    return rows[0] ?? null;
  }

  async countOpenThreadsForUser(
    userId: number,
    client: PrismaService | Prisma.TransactionClient = this.prisma,
  ): Promise<number> {
    const rows = await client.$queryRawUnsafe<Array<{ total: number }>>(
      `SELECT COUNT(*)::int AS total
       FROM threads
       WHERE assigned_user_id = $1
         AND attention_mode = 'HUMAN'
         AND thread_status = 'OPEN'`,
      userId,
    );
    return rows[0]?.total ?? 0;
  }

  countOpenThreadsForUsers(
    userIds: number[],
    client: PrismaService | Prisma.TransactionClient = this.prisma,
  ): Promise<Array<{ userId: number; total: number }>> {
    return client.$queryRawUnsafe<Array<{ userId: number; total: number }>>(
      `SELECT assigned_user_id AS "userId", COUNT(*)::int AS total
       FROM threads
       WHERE assigned_user_id = ANY($1::int[])
         AND attention_mode = 'HUMAN'
         AND thread_status = 'OPEN'
       GROUP BY assigned_user_id`,
      userIds,
    );
  }

  async lockThreadForAssignment(
    sessionId: string,
    client: PrismaService | Prisma.TransactionClient = this.prisma,
  ): Promise<LockedThreadAssignmentRow | null> {
    const rows = await client.$queryRawUnsafe<LockedThreadAssignmentRow[]>(
      `SELECT
         id AS "threadId",
         session_id AS "sessionId",
         actor_external_id AS "actorExternalId",
         object_type AS "objectType",
         source_channel AS "sourceChannel",
         attention_mode AS "attentionMode",
         assigned_user_id AS "assignedUserId",
         thread_status AS "threadStatus",
         metadata AS "metadata",
         last_assigned_user_id AS "lastAssignedUserId"
       FROM threads
       WHERE session_id = $1
       LIMIT 1
       FOR UPDATE`,
      sessionId,
    );
    return rows[0] ?? null;
  }

  findPhoneAccessUserIds(
    phone: string,
    candidateIds: number[],
  ): Promise<Array<{ userId: number }>> {
    return this.prisma.$queryRawUnsafe<Array<{ userId: number }>>(
      `SELECT user_id AS "userId"
       FROM user_phone_access
       WHERE phone = $1
         AND user_id = ANY($2::int[])`,
      phone,
      candidateIds,
    );
  }

  async findRoundRobinCursor(
    scopeKey: string,
    client: PrismaService | Prisma.TransactionClient = this.prisma,
  ): Promise<number | null> {
    const rows = await client.$queryRawUnsafe<
      Array<{ lastUserId: number | null }>
    >(
      `SELECT last_user_id AS "lastUserId"
       FROM thread_assignment_cursor
       WHERE scope_key = $1
       LIMIT 1`,
      scopeKey,
    );
    return rows[0]?.lastUserId ?? null;
  }

  async upsertRoundRobinCursor(
    scopeKey: string,
    userId: number,
    client: PrismaService | Prisma.TransactionClient = this.prisma,
  ): Promise<void> {
    await client.$executeRawUnsafe(
      `INSERT INTO thread_assignment_cursor (scope_key, last_user_id, updated_at)
       VALUES ($1, $2, now())
       ON CONFLICT (scope_key)
       DO UPDATE SET
         last_user_id = EXCLUDED.last_user_id,
         updated_at = now()`,
      scopeKey,
      userId,
    );
  }

  executeAutoAssign(
    sessionId: string,
    userId: number,
    assignmentSource: string,
    client: PrismaService | Prisma.TransactionClient = this.prisma,
  ): Promise<ThreadAssignmentMutationRow[]> {
    return client.$queryRawUnsafe<ThreadAssignmentMutationRow[]>(
      `UPDATE threads
       SET
         assigned_user_id = $2::integer,
         assigned_at = now(),
         assignment_source = $3::varchar(32),
         last_assigned_user_id = $2::integer,
         queue_entered_at = COALESCE(queue_entered_at, now()),
         updated_at = now()
       WHERE session_id = $1
         AND attention_mode = 'HUMAN'
         AND thread_status = 'OPEN'
         AND assigned_user_id IS NULL
       RETURNING
         id AS "threadId",
         assigned_at AS "assignedAt",
         queue_entered_at AS "queueEnteredAt"`,
      sessionId,
      userId,
      assignmentSource,
    );
  }

  executeManualAssign(
    sessionId: string,
    userId: number,
    client: PrismaService | Prisma.TransactionClient = this.prisma,
  ): Promise<ThreadAssignmentMutationRow[]> {
    return client.$queryRawUnsafe<ThreadAssignmentMutationRow[]>(
      `UPDATE threads
       SET
         assigned_user_id = $2::integer,
         assigned_at = now(),
         assignment_source = 'manual',
         last_assigned_user_id = $2::integer,
         queue_entered_at = COALESCE(queue_entered_at, now()),
         updated_at = now()
       WHERE session_id = $1
         AND attention_mode = 'HUMAN'
         AND thread_status = 'OPEN'
       RETURNING
         id AS "threadId",
         assigned_at AS "assignedAt",
         queue_entered_at AS "queueEnteredAt"`,
      sessionId,
      userId,
    );
  }

  executeClaim(
    sessionId: string,
    userId: number,
    client: PrismaService | Prisma.TransactionClient = this.prisma,
  ): Promise<ThreadAssignmentMutationRow[]> {
    return client.$queryRawUnsafe<ThreadAssignmentMutationRow[]>(
      `UPDATE threads
       SET
         assigned_user_id = $2::integer,
         assigned_at = now(),
         assignment_source = 'claim',
         last_assigned_user_id = $2::integer,
         queue_entered_at = COALESCE(queue_entered_at, now()),
         updated_at = now()
       WHERE session_id = $1
         AND attention_mode = 'HUMAN'
         AND thread_status = 'OPEN'
         AND (assigned_user_id IS NULL OR assigned_user_id = $2::integer)
       RETURNING
         id AS "threadId",
         assigned_at AS "assignedAt",
         queue_entered_at AS "queueEnteredAt"`,
      sessionId,
      userId,
    );
  }

  executeRelease(
    sessionId: string,
    currentAssigneeId: number,
    client: PrismaService | Prisma.TransactionClient = this.prisma,
  ): Promise<ThreadAssignmentMutationRow[]> {
    return client.$queryRawUnsafe<ThreadAssignmentMutationRow[]>(
      `UPDATE threads
       SET
         assigned_user_id = NULL,
         assigned_at = NULL,
         assignment_source = NULL,
         last_assigned_user_id = COALESCE(last_assigned_user_id, assigned_user_id),
         queue_entered_at = now(),
         updated_at = now()
       WHERE session_id = $1
         AND attention_mode = 'HUMAN'
         AND thread_status = 'OPEN'
         AND assigned_user_id = $2::integer
       RETURNING
         id AS "threadId",
         assigned_at AS "assignedAt",
         queue_entered_at AS "queueEnteredAt"`,
      sessionId,
      currentAssigneeId,
    );
  }
}
