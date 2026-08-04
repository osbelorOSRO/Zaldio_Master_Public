import { DateTime } from 'luxon';

// ─── Types ───────────────────────────────────────────────────────────────────

export type QueueAlertLevel = 'warning' | 'critical';

export type QueueTimingFields = {
  queueBusinessAgeMs?: number;
  queueAlertLevel?: QueueAlertLevel | null;
  queueSlaRunning?: boolean;
  queueSlaPaused?: boolean;
  queueSlaEvaluatedAt?: Date | null;
};

export type ThreadAssignmentScheduleEntry = {
  weekday: 0 | 1 | 2 | 3 | 4 | 5 | 6;
  startTime: string;
  endTime: string;
  isEnabled: boolean;
};

export type ThreadAssignmentMode = 'manual' | 'claim' | 'round_robin';
export type ThreadAssignmentScope = 'by_phone_access' | 'all_agents';

export type ThreadAssignmentSettings = {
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
  schedule: ThreadAssignmentScheduleEntry[];
};

// ─── Constants ───────────────────────────────────────────────────────────────

const DEFAULT_QUEUE_WARNING_MS = 10 * 60 * 1000;
const DEFAULT_QUEUE_CRITICAL_MS = 30 * 60 * 1000;

// ─── Threshold helpers ───────────────────────────────────────────────────────

export function getQueueThresholdsMs(settings: ThreadAssignmentSettings): {
  warningMs: number;
  criticalMs: number;
} {
  const warningMs =
    settings.queueWarningMinutes > 0
      ? settings.queueWarningMinutes * 60_000
      : DEFAULT_QUEUE_WARNING_MS;
  const configuredCriticalMs =
    settings.queueCriticalMinutes > 0
      ? settings.queueCriticalMinutes * 60_000
      : DEFAULT_QUEUE_CRITICAL_MS;
  return {
    warningMs,
    criticalMs: Math.max(configuredCriticalMs, warningMs + 1),
  };
}

// ─── Schedule window helpers (Luxon-based, used for business-age calculation) ─

export function buildScheduleWindow(
  baseDay: DateTime,
  entry: ThreadAssignmentScheduleEntry,
): { start: DateTime; end: DateTime } | null {
  const [startHour, startMinute] = entry.startTime.split(':').map(Number);
  const [endHour, endMinute] = entry.endTime.split(':').map(Number);
  if (
    [startHour, startMinute, endHour, endMinute].some((v) => Number.isNaN(v))
  ) {
    return null;
  }
  const start = baseDay.set({
    hour: startHour,
    minute: startMinute,
    second: 0,
    millisecond: 0,
  });
  const end = baseDay.set({
    hour: endHour,
    minute: endMinute,
    second: 0,
    millisecond: 0,
  });
  if (!start.isValid || !end.isValid || end <= start) return null;
  return { start, end };
}

// Luxon weekday: 1=Mon..7=Sun → schedule convention: 0=Sun, 1=Mon..6=Sat
function toLuxonScheduleWeekday(dt: DateTime): 0 | 1 | 2 | 3 | 4 | 5 | 6 {
  return (dt.weekday % 7) as 0 | 1 | 2 | 3 | 4 | 5 | 6;
}

export function isWithinScheduleWindow(
  localNow: DateTime,
  entry: ThreadAssignmentScheduleEntry,
): boolean {
  if (toLuxonScheduleWeekday(localNow) !== entry.weekday) return false;
  const range = buildScheduleWindow(localNow.startOf('day'), entry);
  if (!range) return false;
  return localNow >= range.start && localNow < range.end;
}

// ─── Schedule check (Intl-based, cheap — used for auto-assign gating) ────────

function getLocalWeekdayAndTime(
  date: Date,
  timeZone: string,
): { weekday: 0 | 1 | 2 | 3 | 4 | 5 | 6; time: string } | null {
  try {
    const weekdayLabel = new Intl.DateTimeFormat('en-US', {
      timeZone,
      weekday: 'short',
    }).format(date);
    const timeLabel = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(date);
    const weekdayMap: Record<string, 0 | 1 | 2 | 3 | 4 | 5 | 6> = {
      Sun: 0,
      Mon: 1,
      Tue: 2,
      Wed: 3,
      Thu: 4,
      Fri: 5,
      Sat: 6,
    };
    const weekday = weekdayMap[weekdayLabel];
    if (weekday === undefined) return null;
    return { weekday, time: timeLabel };
  } catch {
    return null;
  }
}

export function isWithinAssignmentSchedule(
  settings: ThreadAssignmentSettings,
  now = new Date(),
): boolean {
  const enabled = (settings.schedule || []).filter(
    (e) => e.isEnabled !== false,
  );
  if (enabled.length === 0) return true;
  const local = getLocalWeekdayAndTime(
    now,
    settings.timezone || 'America/Santiago',
  );
  if (!local) return true;
  return enabled.some(
    (entry) =>
      entry.weekday === local.weekday &&
      entry.startTime <= local.time &&
      local.time < entry.endTime,
  );
}

// ─── Business-age computation ─────────────────────────────────────────────────

export function computeBusinessQueueAge(
  queueEnteredAt: Date,
  settings: ThreadAssignmentSettings,
  now = new Date(),
): { queueBusinessAgeMs: number; queueSlaRunning: boolean } {
  const startMs = queueEnteredAt.getTime();
  const nowMs = now.getTime();
  if (Number.isNaN(startMs) || Number.isNaN(nowMs) || nowMs <= startMs) {
    return { queueBusinessAgeMs: 0, queueSlaRunning: false };
  }

  const enabledWindows = (settings.schedule || []).filter(
    (e) => e.isEnabled !== false,
  );
  if (enabledWindows.length === 0) {
    return {
      queueBusinessAgeMs: Math.max(0, nowMs - startMs),
      queueSlaRunning: true,
    };
  }

  const zone = settings.timezone || 'America/Santiago';
  const startLocal = DateTime.fromJSDate(queueEnteredAt, { zone });
  const nowLocal = DateTime.fromJSDate(now, { zone });
  if (!startLocal.isValid || !nowLocal.isValid || nowLocal <= startLocal) {
    return {
      queueBusinessAgeMs: Math.max(0, nowMs - startMs),
      queueSlaRunning: true,
    };
  }

  let cursor = startLocal.startOf('day');
  const endDay = nowLocal.startOf('day');
  let totalMs = 0;

  while (cursor <= endDay) {
    const weekday = toLuxonScheduleWeekday(cursor);
    const dayWindows = enabledWindows.filter(
      (entry) => entry.weekday === weekday,
    );
    for (const window of dayWindows) {
      const range = buildScheduleWindow(cursor, window);
      if (!range) continue;
      const effectiveStart =
        range.start < startLocal ? startLocal : range.start;
      const effectiveEnd = range.end > nowLocal ? nowLocal : range.end;
      if (effectiveEnd > effectiveStart) {
        totalMs += effectiveEnd.toMillis() - effectiveStart.toMillis();
      }
    }
    cursor = cursor.plus({ days: 1 });
  }

  const queueSlaRunning = enabledWindows.some((entry) =>
    isWithinScheduleWindow(nowLocal, entry),
  );

  return { queueBusinessAgeMs: Math.max(0, totalMs), queueSlaRunning };
}

// ─── SLA deadline projection ──────────────────────────────────────────────────

/**
 * Proyecta el instante de reloj en que la edad hábil de cola alcanzará
 * `targetBusinessMs`, respetando timezone y ventanas del tenant.
 * Devuelve null si no es alcanzable dentro del horizonte de 366 días
 * (p. ej. horario sin ventanas habilitadas).
 */
export function projectQueueSlaDeadline(
  queueEnteredAt: Date,
  settings: ThreadAssignmentSettings,
  targetBusinessMs: number,
): Date | null {
  if (targetBusinessMs <= 0) return queueEnteredAt;
  const enabledWindows = (settings.schedule || []).filter(
    (e) => e.isEnabled !== false,
  );
  if (enabledWindows.length === 0) {
    return new Date(queueEnteredAt.getTime() + targetBusinessMs);
  }

  const zone = settings.timezone || 'America/Santiago';
  const startLocal = DateTime.fromJSDate(queueEnteredAt, { zone });
  if (!startLocal.isValid) {
    return new Date(queueEnteredAt.getTime() + targetBusinessMs);
  }

  let remainingMs = targetBusinessMs;
  let cursor = startLocal.startOf('day');

  for (let day = 0; day < 366; day += 1) {
    const weekday = toLuxonScheduleWeekday(cursor);
    const dayWindows = enabledWindows
      .filter((entry) => entry.weekday === weekday)
      .map((entry) => buildScheduleWindow(cursor, entry))
      .filter(
        (range): range is { start: DateTime; end: DateTime } => range !== null,
      )
      .sort((a, b) => a.start.toMillis() - b.start.toMillis());

    for (const range of dayWindows) {
      const effectiveStart =
        range.start < startLocal ? startLocal : range.start;
      if (range.end <= effectiveStart) continue;
      const windowMs = range.end.toMillis() - effectiveStart.toMillis();
      if (windowMs >= remainingMs) {
        return new Date(effectiveStart.toMillis() + remainingMs);
      }
      remainingMs -= windowMs;
    }
    cursor = cursor.plus({ days: 1 });
  }
  return null;
}

// ─── Queue timing hydration ───────────────────────────────────────────────────

export function computeQueueTiming(
  thread: {
    attentionMode: string | null | undefined;
    assignedUserId: number | null | undefined;
    queueEnteredAt: Date | string | null | undefined;
  },
  settings: ThreadAssignmentSettings,
  now = new Date(),
): QueueTimingFields {
  const base: QueueTimingFields = {
    queueBusinessAgeMs: 0,
    queueAlertLevel: null,
    queueSlaRunning: false,
    queueSlaPaused: false,
    queueSlaEvaluatedAt: now,
  };

  if (
    String(thread.attentionMode || '').toUpperCase() !== 'HUMAN' ||
    thread.assignedUserId ||
    !thread.queueEnteredAt
  ) {
    return base;
  }

  const queueEnteredAt = new Date(thread.queueEnteredAt as string | Date);
  if (Number.isNaN(queueEnteredAt.getTime())) return base;

  const metrics = computeBusinessQueueAge(queueEnteredAt, settings, now);
  const { warningMs, criticalMs } = getQueueThresholdsMs(settings);
  return {
    queueBusinessAgeMs: metrics.queueBusinessAgeMs,
    queueAlertLevel:
      metrics.queueBusinessAgeMs >= criticalMs
        ? 'critical'
        : metrics.queueBusinessAgeMs >= warningMs
          ? 'warning'
          : null,
    queueSlaRunning: metrics.queueSlaRunning,
    queueSlaPaused: !metrics.queueSlaRunning,
    queueSlaEvaluatedAt: now,
  };
}
