import { Archive, CheckCircle2, Inbox } from "lucide-react";
import type { MetaInboxContentJson, MetaInboxThread } from "@/types/metaInbox";
import { normalizeMediaUrl } from "@/utils/mediaUrl";
import { RENDERABLE_MEDIA } from "./constants";
import type { StatusView } from "./constants";
import type { InboxRealtimePayload } from "./types";

const FALLBACK_QUEUE_WARNING_MS = 10 * 60 * 1000;
const FALLBACK_QUEUE_CRITICAL_MS = 30 * 60 * 1000;

export type QueueAlertLevel = "warning" | "critical";

export const formatRelativeTs = (value?: string | null) => {
  if (!value) return "";
  const ts = new Date(value).getTime();
  if (Number.isNaN(ts)) return "";
  const deltaSec = Math.max(1, Math.floor((Date.now() - ts) / 1000));
  if (deltaSec < 60) return "hace 1 min";
  const deltaMin = Math.floor(deltaSec / 60);
  if (deltaMin < 60) return `hace ${deltaMin} min`;
  const deltaH = Math.floor(deltaMin / 60);
  if (deltaH < 24) return `hace ${deltaH} h`;
  const deltaD = Math.floor(deltaH / 24);
  return `hace ${deltaD} d`;
};

export const sortThreads = (items: MetaInboxThread[]) =>
  items.toSorted((a, b) => +new Date(b.lastMessageAt || 0) - +new Date(a.lastMessageAt || 0));

export const extractMedia = (contentJson: MetaInboxContentJson | null | undefined) => {
  const mediaType = String(contentJson?.mediaType || "").toLowerCase();
  const mediaUrl = normalizeMediaUrl(contentJson?.mediaUrl ? String(contentJson.mediaUrl) : "");
  if (mediaUrl && RENDERABLE_MEDIA.has(mediaType)) {
    return { mediaType, mediaUrl } as const;
  }
  // Forma legacy del payload (no presente en MetaInboxContentJson): se castea
  // una sola vez para evitar `any` dispersos.
  type LegacyMessagePayload = {
    message?: {
      attachments?: Array<{ type?: string; payload?: { url?: string } }>;
      attachmentUrls?: string[];
    };
  };
  const legacy = contentJson as LegacyMessagePayload | null | undefined;
  const fallbackAttachments = Array.isArray(legacy?.message?.attachments)
    ? legacy.message!.attachments!
    : [];
  const first = fallbackAttachments[0];
  const fallbackType = String(first?.type || "").toLowerCase();
  const fallbackUrl = normalizeMediaUrl(
    first?.payload?.url
      ? String(first.payload.url)
      : Array.isArray(legacy?.message?.attachmentUrls) && legacy?.message?.attachmentUrls?.[0]
        ? String(legacy.message.attachmentUrls[0])
        : "",
  );
  if (fallbackUrl && RENDERABLE_MEDIA.has(fallbackType)) {
    return { mediaType: fallbackType, mediaUrl: fallbackUrl } as const;
  }
  return null;
};

export const compactActorId = (thread: MetaInboxThread) => {
  const phone = thread.phone?.trim();
  if (phone) return phone;
  const actor = thread.actorExternalId || "";
  const phoneFromJid = actor.match(/^(\d{8,15})@/)?.[1];
  if (phoneFromJid) return phoneFromJid;
  if (actor.length > 24) return `${actor.slice(0, 10)}...${actor.slice(-8)}`;
  return actor;
};

export const normalizeText = (value?: string | null) =>
  String(value || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

export const stageLabel = (value?: string | null) => {
  const raw = String(value || "sin_etapa");
  return raw
    .split("_")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
};

export const assignmentSourceLabel = (value?: string | null) => {
  const raw = String(value || "").trim().toLowerCase();
  if (raw === "claim") return "Claim";
  if (raw === "manual") return "Manual";
  if (raw === "auto_single") return "Auto";
  if (raw === "auto_round_robin") return "Auto RR";
  return "";
};

export const isHumanQueueThread = (thread: MetaInboxThread) =>
  String(thread.attentionMode || "").toUpperCase() === "HUMAN" &&
  !thread.assignedUserId;

export const getQueueAgeMs = (
  thread: Pick<
    MetaInboxThread,
    | "attentionMode"
    | "assignedUserId"
    | "queueEnteredAt"
    | "queueBusinessAgeMs"
    | "queueSlaRunning"
    | "queueSlaEvaluatedAt"
  >,
  now = Date.now(),
) => {
  if (!isHumanQueueThread(thread as MetaInboxThread) || !thread.queueEnteredAt) return 0;
  if (typeof thread.queueBusinessAgeMs === "number") {
    const evaluatedAtMs = thread.queueSlaEvaluatedAt
      ? new Date(thread.queueSlaEvaluatedAt).getTime()
      : Number.NaN;
    const canAdvance =
      thread.queueSlaRunning === true &&
      Number.isFinite(evaluatedAtMs) &&
      now >= evaluatedAtMs;
    return Math.max(
      0,
      thread.queueBusinessAgeMs + (canAdvance ? now - evaluatedAtMs : 0),
    );
  }
  const ts = new Date(thread.queueEnteredAt).getTime();
  if (Number.isNaN(ts)) return 0;
  return Math.max(0, now - ts);
};

export const getQueueAlertLevel = (
  thread: Pick<
    MetaInboxThread,
    | "attentionMode"
    | "assignedUserId"
    | "queueEnteredAt"
    | "queueAlertLevel"
    | "queueBusinessAgeMs"
    | "queueSlaRunning"
    | "queueSlaEvaluatedAt"
  >,
  now = Date.now(),
): QueueAlertLevel | null => {
  if (thread.queueAlertLevel === "warning" || thread.queueAlertLevel === "critical") {
    return thread.queueAlertLevel;
  }
  const ageMs = getQueueAgeMs(thread, now);
  if (ageMs >= FALLBACK_QUEUE_CRITICAL_MS) return "critical";
  if (ageMs >= FALLBACK_QUEUE_WARNING_MS) return "warning";
  return null;
};

export const formatQueueAge = (ageMs: number) => {
  if (ageMs <= 0) return "0m";
  const totalMinutes = Math.max(1, Math.floor(ageMs / 60_000));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${totalMinutes}m`;
};

export const summarizeQueueAlerts = (threads: MetaInboxThread[], now = Date.now()) =>
  threads.reduce(
    (acc, thread) => {
      if (!isHumanQueueThread(thread)) return acc;
      acc.total += 1;
      const level = getQueueAlertLevel(thread, now);
      if (level === "critical") acc.critical += 1;
      else if (level === "warning") acc.warning += 1;
      return acc;
    },
    { total: 0, warning: 0, critical: 0 },
  );

export const statusLabel = (value: StatusView) => {
  if (value === "OPEN") return "Open";
  if (value === "ARCHIVED") return "Archived";
  return "Closed";
};

export const statusIcon = (value: StatusView) => {
  if (value === "OPEN") return Inbox;
  if (value === "ARCHIVED") return Archive;
  return CheckCircle2;
};

export const threadMatchesStatus = (thread: MetaInboxThread, view: StatusView) => {
  const status = String(thread.threadStatus || "OPEN").toUpperCase();
  return status === view;
};

// Función pura: fusiona un payload realtime en la lista de threads
export const mergeThreadIntoList = (
  threads: MetaInboxThread[],
  payload: InboxRealtimePayload,
): MetaInboxThread[] => {
  const sid = payload.sessionId ? String(payload.sessionId) : null;
  if (!sid) return threads;

  const str = (v: unknown) => String(v);
  const orNull = (v: unknown) => (v ? str(v) : null);
  const keepOrNull = <T,>(incoming: T | undefined, current: T): T =>
    incoming !== undefined ? ((incoming ? (str(incoming) as unknown as T) : null) as T) : current;

  const idx = threads.findIndex((t) => t.sessionId === sid);
  if (idx === -1) {
    const newItem: MetaInboxThread = {
      threadId: payload.threadId ? str(payload.threadId) : undefined,
      sessionId: sid,
      actorExternalId: str(payload.actorExternalId),
      objectType: str(payload.objectType),
      sourceChannel: payload.sourceChannel ? str(payload.sourceChannel) : null,
      threadStatus: payload.threadStatus ? str(payload.threadStatus) : "OPEN",
      attentionMode: payload.attentionMode ? str(payload.attentionMode) : "HUMAN",
      threadStage: payload.threadStage ? str(payload.threadStage) : "inicio",
      assignedUserId:
        payload.assignedUserId === undefined
          ? null
          : payload.assignedUserId === null
            ? null
            : Number(payload.assignedUserId),
      assignedUsername:
        payload.assignedUsername === undefined
          ? null
          : payload.assignedUsername
            ? str(payload.assignedUsername)
            : null,
      assignedDisplayName:
        payload.assignedDisplayName === undefined
          ? null
          : payload.assignedDisplayName
            ? str(payload.assignedDisplayName)
            : null,
      assignedAt:
        payload.assignedAt === undefined ? null : payload.assignedAt ? str(payload.assignedAt) : null,
      assignmentSource:
        payload.assignmentSource === undefined
          ? null
          : payload.assignmentSource
            ? str(payload.assignmentSource)
            : null,
      queueEnteredAt:
        payload.queueEnteredAt === undefined
          ? null
          : payload.queueEnteredAt
            ? str(payload.queueEnteredAt)
            : null,
      queueBusinessAgeMs:
        payload.queueBusinessAgeMs === undefined ? 0 : Number(payload.queueBusinessAgeMs || 0),
      queueAlertLevel:
        payload.queueAlertLevel === "warning" || payload.queueAlertLevel === "critical"
          ? payload.queueAlertLevel
          : null,
      queueSlaRunning: payload.queueSlaRunning === true,
      queueSlaPaused: payload.queueSlaPaused === true,
      queueSlaEvaluatedAt:
        payload.queueSlaEvaluatedAt === undefined
          ? null
          : payload.queueSlaEvaluatedAt
            ? str(payload.queueSlaEvaluatedAt)
            : null,
      displayName: payload.displayName ? str(payload.displayName) : "Nuevo",
      phone: payload.phone ? str(payload.phone) : null,
      email: payload.email ? str(payload.email) : null,
      notes: payload.notes ? str(payload.notes) : null,
      city: payload.city ? str(payload.city) : null,
      firstName: null, lastName: null, rut: null, address: null, region: null, comuna: null,
      whatsappBlockStatus: payload.whatsappBlockStatus ? str(payload.whatsappBlockStatus) : null,
      whatsappBlockUpdatedAt: payload.whatsappBlockUpdatedAt ? str(payload.whatsappBlockUpdatedAt) : null,
      whatsappBlockJidUsed: payload.whatsappBlockJidUsed ? str(payload.whatsappBlockJidUsed) : null,
      lastMessageText: payload.lastMessageText ? str(payload.lastMessageText) : payload.contentText ? str(payload.contentText) : null,
      lastDirection: payload.lastDirection ? str(payload.lastDirection) : payload.direction ? str(payload.direction) : "INCOMING",
      lastMessageAt: payload.lastMessageAt ? str(payload.lastMessageAt) : payload.occurredAt ? str(payload.occurredAt) : new Date().toISOString(),
    };
    return sortThreads([newItem, ...threads]);
  }

  const cur = threads[idx];
  const updated: MetaInboxThread = {
    ...cur,
    threadId: payload.threadId ? str(payload.threadId) : cur.threadId,
    actorExternalId: payload.actorExternalId ? str(payload.actorExternalId) : cur.actorExternalId,
    objectType: payload.objectType ? str(payload.objectType) : cur.objectType,
    sourceChannel: keepOrNull(payload.sourceChannel, cur.sourceChannel),
    threadStatus: payload.threadStatus ? str(payload.threadStatus) : cur.threadStatus,
    attentionMode: payload.attentionMode ? str(payload.attentionMode) : cur.attentionMode,
    threadStage: payload.threadStage ? str(payload.threadStage) : cur.threadStage,
    assignedUserId:
      payload.assignedUserId === undefined
        ? cur.assignedUserId
        : payload.assignedUserId === null
          ? null
          : Number(payload.assignedUserId),
    assignedUsername:
      payload.assignedUsername === undefined
        ? cur.assignedUsername ?? null
        : payload.assignedUsername
          ? str(payload.assignedUsername)
          : null,
    assignedDisplayName:
      payload.assignedDisplayName === undefined
        ? cur.assignedDisplayName ?? null
        : payload.assignedDisplayName
          ? str(payload.assignedDisplayName)
          : null,
    assignedAt:
      payload.assignedAt === undefined
        ? cur.assignedAt ?? null
        : payload.assignedAt
          ? str(payload.assignedAt)
          : null,
    assignmentSource:
      payload.assignmentSource === undefined
        ? cur.assignmentSource ?? null
        : payload.assignmentSource
          ? str(payload.assignmentSource)
          : null,
    queueEnteredAt:
      payload.queueEnteredAt === undefined
        ? cur.queueEnteredAt ?? null
        : payload.queueEnteredAt
          ? str(payload.queueEnteredAt)
          : null,
    queueBusinessAgeMs:
      payload.queueBusinessAgeMs === undefined
        ? cur.queueBusinessAgeMs ?? 0
        : Number(payload.queueBusinessAgeMs || 0),
    queueAlertLevel:
      payload.queueAlertLevel === undefined
        ? cur.queueAlertLevel ?? null
        : payload.queueAlertLevel === "warning" || payload.queueAlertLevel === "critical"
          ? payload.queueAlertLevel
          : null,
    queueSlaRunning:
      payload.queueSlaRunning === undefined
        ? cur.queueSlaRunning ?? false
        : payload.queueSlaRunning === true,
    queueSlaPaused:
      payload.queueSlaPaused === undefined
        ? cur.queueSlaPaused ?? false
        : payload.queueSlaPaused === true,
    queueSlaEvaluatedAt:
      payload.queueSlaEvaluatedAt === undefined
        ? cur.queueSlaEvaluatedAt ?? null
        : payload.queueSlaEvaluatedAt
          ? str(payload.queueSlaEvaluatedAt)
          : null,
    displayName: payload.displayName ? str(payload.displayName) : cur.displayName,
    phone: keepOrNull(payload.phone, cur.phone),
    email: keepOrNull(payload.email, cur.email),
    notes: keepOrNull(payload.notes, cur.notes),
    city: keepOrNull(payload.city, cur.city),
    firstName: keepOrNull(payload.firstName, cur.firstName),
    lastName: keepOrNull(payload.lastName, cur.lastName),
    rut: keepOrNull(payload.rut, cur.rut),
    address: keepOrNull(payload.address, cur.address),
    region: keepOrNull(payload.region, cur.region),
    whatsappBlockStatus: keepOrNull(payload.whatsappBlockStatus, cur.whatsappBlockStatus ?? null),
    whatsappBlockUpdatedAt: keepOrNull(payload.whatsappBlockUpdatedAt, cur.whatsappBlockUpdatedAt ?? null),
    whatsappBlockJidUsed: keepOrNull(payload.whatsappBlockJidUsed, cur.whatsappBlockJidUsed ?? null),
    lastMessageText: payload.lastMessageText !== undefined
      ? orNull(payload.lastMessageText)
      : payload.contentText !== undefined
        ? orNull(payload.contentText)
        : cur.lastMessageText,
    lastDirection: payload.lastDirection !== undefined
      ? str(payload.lastDirection)
      : payload.direction !== undefined
        ? str(payload.direction)
        : cur.lastDirection,
    lastMessageAt: payload.lastMessageAt !== undefined
      ? str(payload.lastMessageAt)
      : payload.occurredAt !== undefined
        ? str(payload.occurredAt)
        : cur.lastMessageAt,
  };
  const copy = [...threads];
  copy[idx] = updated;
  return sortThreads(copy);
};

export const attentionClass = (_mode?: string) => "text-muted-foreground";

export const channelClass = (_objectType?: string) => "text-muted-foreground";
