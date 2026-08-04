import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CacheService } from '../cache/cache.service';
import { SettingsRepository } from './repositories/settings.repository';
import { ActorLifecycleState, ScoreOperator } from '../actor/actor.types';

export type ThreadAssignmentSettings = {
  id: number;
  mode: 'manual' | 'claim' | 'round_robin';
  assignment_scope: 'by_phone_access' | 'all_agents';
  allow_reassignment: boolean;
  auto_assign_on_human: boolean;
  sticky_assignment: boolean;
  timezone: string;
  max_open_threads_per_user: number | null;
  queue_warning_minutes: number;
  queue_critical_minutes: number;
  updated_at: Date | string;
  schedule: ThreadAssignmentScheduleEntry[];
};

export type ThreadAssignmentScheduleEntry = {
  weekday: 0 | 1 | 2 | 3 | 4 | 5 | 6;
  start_time: string;
  end_time: string;
  is_enabled: boolean;
};

@Injectable()
export class SettingsService {
  constructor(
    private readonly repo: SettingsRepository,
    private readonly cache: CacheService,
  ) {}

  async getThreadAssignmentSettings(): Promise<ThreadAssignmentSettings> {
    const rows = await this.repo.findThreadAssignmentSettingsRow();
    const schedule = await this.repo.listThreadAssignmentSchedule();
    return {
      ...rows[0],
      schedule,
    };
  }

  async updateThreadAssignmentSettings(
    patch: Partial<ThreadAssignmentSettings>,
  ): Promise<ThreadAssignmentSettings> {
    const current = await this.getThreadAssignmentSettings();
    const nextMode = patch.mode ?? current.mode;
    const nextAutoAssign = normalizeAutoAssignOnHuman(
      nextMode,
      patch.auto_assign_on_human ?? current.auto_assign_on_human,
    );
    const nextQueueWarning =
      patch.queue_warning_minutes ?? current.queue_warning_minutes;
    const nextQueueCritical =
      patch.queue_critical_minutes ?? current.queue_critical_minutes;
    if (nextQueueCritical <= nextQueueWarning) {
      throw new BadRequestException(
        'queue_critical_minutes debe ser mayor que queue_warning_minutes',
      );
    }

    await this.repo.updateThreadAssignmentSettingsRow({
      mode: nextMode,
      assignmentScope: patch.assignment_scope ?? current.assignment_scope,
      allowReassignment: patch.allow_reassignment ?? current.allow_reassignment,
      autoAssignOnHuman: nextAutoAssign,
      stickyAssignment: patch.sticky_assignment ?? current.sticky_assignment,
      timezone: patch.timezone?.trim() || current.timezone,
      maxOpenThreadsPerUser:
        patch.max_open_threads_per_user === undefined
          ? current.max_open_threads_per_user
          : patch.max_open_threads_per_user,
      queueWarningMinutes: nextQueueWarning,
      queueCriticalMinutes: nextQueueCritical,
    });

    if (patch.schedule !== undefined) {
      await this.repo.replaceThreadAssignmentSchedule(patch.schedule);
    }

    await this.cache.del('thread:assignment-settings');

    return this.getThreadAssignmentSettings();
  }

  listTransitionRules() {
    return this.repo.listTransitionRules().then(normalizeTransitionRules);
  }

  async updateTransitionThreshold(id: string, score_threshold: number) {
    const rule = await this.repo.findTransitionRuleById(id);
    if (!rule) throw new NotFoundException(`transition_rule_not_found:${id}`);
    if (rule.target_state === ActorLifecycleState.CHURNED) {
      throw new BadRequestException(
        'churned_fallback_threshold_is_not_editable',
      );
    }

    if (
      rule.target_state === ActorLifecycleState.BLOCKED ||
      rule.target_state === ActorLifecycleState.NEW
    ) {
      return this.repo.updateTransitionRule(id, {
        target_state: ActorLifecycleState.BLOCKED,
        score_operator: ScoreOperator.LT,
        score_threshold,
        required_current_state: null,
        priority: 2,
        is_active: true,
        description: `Score < ${score_threshold} → BLOCKED`,
      });
    }

    if (rule.target_state === ActorLifecycleState.QUALIFIED) {
      return this.repo.updateTransitionRule(id, {
        target_state: ActorLifecycleState.QUALIFIED,
        score_operator: ScoreOperator.GTE,
        score_threshold,
        required_current_state: null,
        priority: 1,
        is_active: true,
        description: `Score >= ${score_threshold} → QUALIFIED`,
      });
    }

    throw new BadRequestException('unsupported_transition_rule_target_state');
  }

  listSignalScoringRules() {
    return this.repo.listSignalScoringRules();
  }

  async updateSignalDelta(id: string, delta: number) {
    const rule = await this.repo.findSignalScoringRuleById(id);
    if (!rule)
      throw new NotFoundException(`signal_scoring_rule_not_found:${id}`);

    return this.repo.updateSignalScoringRuleDelta(id, delta);
  }
}

function normalizeAutoAssignOnHuman(
  mode: ThreadAssignmentSettings['mode'],
  autoAssignOnHuman: boolean,
): boolean {
  if (mode === 'manual' || mode === 'claim') return false;
  return autoAssignOnHuman;
}

function normalizeTransitionRules(
  rules: Array<{
    id: string;
    target_state: 'NEW' | 'QUALIFIED' | 'CHURNED' | 'BLOCKED';
    score_operator: 'lt' | 'lte' | 'gt' | 'gte' | 'eq' | null;
    score_threshold: unknown;
    required_current_state: 'NEW' | 'QUALIFIED' | 'CHURNED' | 'BLOCKED' | null;
    priority: number;
    is_active: boolean;
    description: string | null;
  }>,
) {
  const qualified = rules.find(
    (rule) => rule.target_state === ActorLifecycleState.QUALIFIED,
  );
  const blocked =
    rules.find((rule) => rule.target_state === ActorLifecycleState.BLOCKED) ??
    rules.find((rule) => rule.target_state === ActorLifecycleState.NEW);
  const churned = rules.find(
    (rule) => rule.target_state === ActorLifecycleState.CHURNED,
  );

  const normalized: typeof rules = [];

  if (qualified) {
    normalized.push({
      ...qualified,
      target_state: ActorLifecycleState.QUALIFIED,
      score_operator: ScoreOperator.GTE,
      priority: 1,
      required_current_state: null,
      description: `Score >= ${qualified.score_threshold} → QUALIFIED`,
    });
  }

  if (blocked) {
    const blockedThreshold = blocked.score_threshold ?? 0;
    normalized.push({
      ...blocked,
      target_state: ActorLifecycleState.BLOCKED,
      score_operator: ScoreOperator.LT,
      score_threshold: blockedThreshold,
      priority: 2,
      required_current_state: null,
      description: `Score < ${blockedThreshold} → BLOCKED`,
    });
  }

  if (churned) {
    normalized.push({
      ...churned,
      target_state: ActorLifecycleState.CHURNED,
      score_operator: null,
      score_threshold: null,
      priority: 3,
      required_current_state: null,
      description: 'Fallback → CHURNED',
    });
  }

  return normalized;
}
