import React from "react";
import { PanelRight, ShoppingBag } from "lucide-react";
import type { MetaInboxThread } from "@/types/metaInbox";
import {
  assignmentSourceLabel,
  attentionClass,
  channelClass,
  compactActorId,
  formatQueueAge,
  formatRelativeTs,
  getQueueAgeMs,
  getQueueAlertLevel,
  normalizeText,
  stageLabel,
} from "../utils";
import { s } from "../styles";
import { ChannelIcon } from "./ChannelIcon";
import { AttentionIcon } from "./AttentionIcon";

interface Props {
  thread: MetaInboxThread;
  unreadCount?: number;
  nowTick: number;
  active: boolean;
  onSelect: () => void;
  onViewDetail: () => void;
}

export const ThreadItem: React.FC<Props> = ({
  thread,
  unreadCount = 0,
  nowTick,
  active,
  onSelect,
  onViewDetail,
}) => {
  const attentionMode = String(thread.attentionMode || "HUMAN").toUpperCase();
  const actorLabel = compactActorId(thread);
  const hasUsefulName = !!thread.displayName && normalizeText(thread.displayName) !== "nuevo";
  const title = hasUsefulName ? thread.displayName : actorLabel || "Nuevo";
  const subtitle = hasUsefulName && actorLabel ? actorLabel : "";
  const stage = stageLabel(thread.threadStage);
  const assignedLabel = thread.assignedDisplayName || thread.assignedUsername || null;
  const assignmentLabel = assignmentSourceLabel(thread.assignmentSource);
  const queueAlertLevel = getQueueAlertLevel(thread, nowTick);
  const queueAgeMs = getQueueAgeMs(thread, nowTick);

  const marketplaceTitle = (() => {
    if (String(thread.objectType || "").toUpperCase() !== "FACEBOOK") return null;
    const mp = (thread.metadata as Record<string, unknown> | null | undefined)?.["marketplace"] as
      | Record<string, unknown>
      | undefined;
    return typeof mp?.title === "string" ? mp.title : null;
  })();

  const channelLabel = (() => {
    const t = String(thread.objectType || "PAGE").toUpperCase();
    if (t === "FACEBOOK") return "Marketplace";
    if (t === "WHATSAPP") return "WhatsApp";
    if (t === "INSTAGRAM") return "Instagram";
    if (t === "PAGE") return "Fanpage";
    return t;
  })();

  return (
    <div
      className={`${s.threadItem} [content-visibility:auto] [contain-intrinsic-size:0_72px]`}
    >
      <div className={`${s.threadRow} ${active ? s.threadItemActive : ""}`}>
        <button
          type="button"
          onClick={onSelect}
          onDoubleClick={onSelect}
          className={s.threadMainButton}
        >
          <div className="flex min-w-0 items-start gap-2">
            <span title={channelLabel} className="shrink-0 mt-0.5">
              <ChannelIcon objectType={thread.objectType} className={`h-4 w-4 ${channelClass(thread.objectType)}`} />
            </span>
            <div className="min-w-0 flex-1">
              <div className={s.threadTop}>
                <span className={`${s.threadName} truncate pr-2`}>{title}</span>
                <div className="flex shrink-0 items-center gap-1">
                  <span className={s.threadTime}>
                    {formatRelativeTs(thread.lastMessageAt)}
                  </span>
                  <button
                    type="button"
                    onClick={onViewDetail}
                    className={s.menuButton}
                    aria-label="Ver detalle"
                    title="Ver detalle"
                  >
                    <PanelRight size={14} />
                  </button>
                </div>
              </div>
              <div className="mt-1 flex min-w-0 items-center gap-2">
                <div className={`${s.threadPreview} min-w-0 flex-1 truncate`}>
                  {thread.lastMessageText || "(sin texto)"}
                </div>
                {unreadCount > 0 && (
                  <span
                    className="inline-flex h-7 min-w-7 shrink-0 items-center justify-center rounded-full bg-primary px-1.5 text-[11px] font-semibold text-primary-foreground"
                    aria-label={`${unreadCount} mensajes sin leer`}
                    title={`${unreadCount} mensajes sin leer`}
                  >
                    {unreadCount}
                  </span>
                )}
              </div>
              {marketplaceTitle && (
                <div className="mt-1 flex min-w-0 items-center gap-1">
                  <ShoppingBag className="h-3 w-3 shrink-0 text-muted-foreground" />
                  <span className="min-w-0 truncate text-[10px] text-muted-foreground">{marketplaceTitle}</span>
                </div>
              )}
              <div className="mt-2 flex min-w-0 items-center gap-1.5">
                <span title={attentionMode} className="shrink-0">
                  <AttentionIcon mode={attentionMode} className={`h-3.5 w-3.5 ${attentionClass(attentionMode)}`} />
                </span>
                <span className="min-w-0 truncate text-[10px] font-medium text-foreground/70" title={thread.threadStage || ""}>
                  {stage}
                </span>
                {String(thread.attentionMode || "").toUpperCase() === "HUMAN" &&
                  !thread.assignedUserId && (
                    <span className="shrink-0 rounded border border-border bg-muted px-1.5 py-0.5 text-[9px] font-semibold text-foreground">
                      Cola
                    </span>
                  )}
                {queueAlertLevel && (
                  <span
                    className="shrink-0 rounded border border-border bg-muted px-1.5 py-0.5 text-[9px] font-semibold text-foreground"
                    title={`Tiempo en cola: ${formatQueueAge(queueAgeMs)}`}
                  >
                    {queueAlertLevel === "critical" ? "Crítico" : "Alerta"} {formatQueueAge(queueAgeMs)}
                  </span>
                )}
                {assignedLabel && (
                  <span
                    className="min-w-0 truncate rounded border border-border bg-muted px-1.5 py-0.5 text-[9px] font-semibold text-foreground"
                    title={`Asignado a ${assignedLabel}`}
                  >
                    {assignedLabel}
                  </span>
                )}
                {assignedLabel && assignmentLabel && (
                  <span
                    className="shrink-0 rounded border border-border bg-muted px-1.5 py-0.5 text-[9px] font-semibold text-foreground"
                    title={`Origen: ${assignmentLabel}`}
                  >
                    {assignmentLabel}
                  </span>
                )}
                {subtitle && (
                  <span className="min-w-0 truncate text-[10px] text-muted-foreground">
                    {subtitle}
                  </span>
                )}
              </div>
            </div>
          </div>
        </button>
      </div>
    </div>
  );
};
