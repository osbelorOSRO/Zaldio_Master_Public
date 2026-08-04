import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma/prisma.service';
import type {
  ThreadAssignmentSettings,
  ThreadAssignmentScheduleEntry,
} from '../settings.service';

const THREAD_ASSIGNMENT_SETTINGS_SELECT = `
  SELECT
    id,
    mode,
    assignment_scope,
    allow_reassignment,
    auto_assign_on_human,
    sticky_assignment,
    timezone,
    max_open_threads_per_user,
    queue_warning_minutes,
    queue_critical_minutes,
    updated_at
  FROM thread_assignment_settings
  WHERE id = 1
  LIMIT 1
`;

const TRANSITION_RULE_SELECT = {
  id: true,
  target_state: true,
  score_operator: true,
  score_threshold: true,
  required_current_state: true,
  priority: true,
  is_active: true,
  description: true,
} as const;

const SIGNAL_SCORING_RULE_SELECT = {
  id: true,
  signal_type: true,
  polarity: true,
  delta: true,
  is_active: true,
  description: true,
} as const;

@Injectable()
export class SettingsRepository {
  constructor(private readonly prisma: PrismaService) {}

  findThreadAssignmentSettingsRow(): Promise<ThreadAssignmentSettings[]> {
    return this.prisma.$queryRawUnsafe<ThreadAssignmentSettings[]>(
      THREAD_ASSIGNMENT_SETTINGS_SELECT,
    );
  }

  async updateThreadAssignmentSettingsRow(input: {
    mode: string;
    assignmentScope: string;
    allowReassignment: boolean;
    autoAssignOnHuman: boolean;
    stickyAssignment: boolean;
    timezone: string;
    maxOpenThreadsPerUser: number | null;
    queueWarningMinutes: number;
    queueCriticalMinutes: number;
  }): Promise<void> {
    await this.prisma.$executeRawUnsafe(
      `UPDATE thread_assignment_settings
       SET
         mode = $1,
         assignment_scope = $2,
         allow_reassignment = $3,
         auto_assign_on_human = $4,
         sticky_assignment = $5,
         timezone = $6,
         max_open_threads_per_user = $7,
         queue_warning_minutes = $8,
         queue_critical_minutes = $9,
         updated_at = now()
       WHERE id = 1`,
      input.mode,
      input.assignmentScope,
      input.allowReassignment,
      input.autoAssignOnHuman,
      input.stickyAssignment,
      input.timezone,
      input.maxOpenThreadsPerUser,
      input.queueWarningMinutes,
      input.queueCriticalMinutes,
    );
  }

  listTransitionRules() {
    return this.prisma.lifecycle_transition_rules.findMany({
      orderBy: { priority: 'asc' },
      select: TRANSITION_RULE_SELECT,
    });
  }

  findTransitionRuleById(id: string) {
    return this.prisma.lifecycle_transition_rules.findUnique({
      where: { id },
    });
  }

  updateTransitionRule(
    id: string,
    data: {
      target_state?: 'NEW' | 'QUALIFIED' | 'CHURNED' | 'BLOCKED';
      score_operator?: 'lt' | 'lte' | 'gt' | 'gte' | 'eq' | null;
      score_threshold?: number | null;
      required_current_state?:
        'NEW' | 'QUALIFIED' | 'CHURNED' | 'BLOCKED' | null;
      priority?: number;
      is_active?: boolean;
      description?: string | null;
    },
  ) {
    return this.prisma.lifecycle_transition_rules.update({
      where: { id },
      data,
      select: TRANSITION_RULE_SELECT,
    });
  }

  listSignalScoringRules() {
    return this.prisma.signal_scoring_rules.findMany({
      orderBy: { signal_type: 'asc' },
      select: SIGNAL_SCORING_RULE_SELECT,
    });
  }

  findSignalScoringRuleById(id: string) {
    return this.prisma.signal_scoring_rules.findUnique({ where: { id } });
  }

  updateSignalScoringRuleDelta(id: string, delta: number) {
    return this.prisma.signal_scoring_rules.update({
      where: { id },
      data: { delta },
      select: SIGNAL_SCORING_RULE_SELECT,
    });
  }

  listThreadAssignmentSchedule(): Promise<ThreadAssignmentScheduleEntry[]> {
    return this.prisma.$queryRawUnsafe<ThreadAssignmentScheduleEntry[]>(
      `SELECT
        weekday,
        to_char(start_time, 'HH24:MI') AS start_time,
        to_char(end_time, 'HH24:MI') AS end_time,
        is_enabled
       FROM thread_assignment_schedule
       ORDER BY weekday ASC, start_time ASC`,
    );
  }

  async replaceThreadAssignmentSchedule(
    entries: ThreadAssignmentScheduleEntry[],
  ): Promise<void> {
    await this.prisma.$executeRawUnsafe(
      `DELETE FROM thread_assignment_schedule`,
    );
    for (const entry of entries) {
      await this.prisma.$executeRawUnsafe(
        `INSERT INTO thread_assignment_schedule (
          weekday,
          start_time,
          end_time,
          is_enabled,
          updated_at
        )
        VALUES ($1, $2::time, $3::time, $4, now())`,
        entry.weekday,
        entry.start_time,
        entry.end_time,
        entry.is_enabled !== false,
      );
    }
  }
}
