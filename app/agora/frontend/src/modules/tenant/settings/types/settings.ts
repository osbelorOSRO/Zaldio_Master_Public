export interface TransitionRule {
  id: string;
  target_state: "NEW" | "QUALIFIED" | "CHURNED" | "BLOCKED";
  score_operator: "lt" | "lte" | "gt" | "gte" | "eq" | null;
  score_threshold: string | null;
  required_current_state: "NEW" | "QUALIFIED" | "CHURNED" | "BLOCKED" | null;
  priority: number;
  is_active: boolean;
  description: string | null;
}

export interface SignalScoringRule {
  id: string;
  signal_type: string;
  polarity: "POSITIVE" | "NEGATIVE" | "NONE";
  delta: string;
  is_active: boolean;
  description: string | null;
}

export interface ThreadAssignmentScheduleEntry {
  weekday: 0 | 1 | 2 | 3 | 4 | 5 | 6;
  start_time: string;
  end_time: string;
  is_enabled: boolean;
}

export interface ThreadAssignmentSettings {
  id: number;
  mode: "manual" | "claim" | "round_robin";
  assignment_scope: "by_phone_access" | "all_agents";
  allow_reassignment: boolean;
  auto_assign_on_human: boolean;
  sticky_assignment: boolean;
  timezone: string;
  max_open_threads_per_user: number | null;
  queue_warning_minutes: number;
  queue_critical_minutes: number;
  updated_at: string;
  schedule: ThreadAssignmentScheduleEntry[];
}
