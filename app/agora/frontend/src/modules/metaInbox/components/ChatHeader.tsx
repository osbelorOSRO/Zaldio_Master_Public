import React from "react";
import { Hand, Undo2 } from "lucide-react";
import type { MetaInboxThread } from "@/types/metaInbox";
import { assignmentSourceLabel, attentionClass, channelClass, compactActorId, formatQueueAge, getQueueAgeMs, normalizeText, stageLabel, type QueueAlertLevel } from "../utils";
import { s } from "../styles";
import { ChannelIcon } from "./ChannelIcon";
import { AttentionIcon } from "./AttentionIcon";

interface Props {
  thread: MetaInboxThread;
  nowTick: number;
  blocked: boolean;
  queueAlertLevel: QueueAlertLevel | null;
  queueWaiting: boolean;
  canClaim: boolean;
  claiming: boolean;
  canRelease: boolean;
  releasing: boolean;
  onClaim: () => void;
  onRelease: () => void;
  onClose: () => void;
}

export const ChatHeader: React.FC<Props> = ({
  thread,
  nowTick,
  blocked,
  queueAlertLevel,
  queueWaiting,
  canClaim,
  claiming,
  canRelease,
  releasing,
  onClaim,
  onRelease,
  onClose,
}) => {
  const assignedLabel = thread.assignedDisplayName || thread.assignedUsername || null;
  const assignmentLabel = assignmentSourceLabel(thread.assignmentSource);
  const queueAgeMs = getQueueAgeMs(thread, nowTick);
  const displayTitle =
    normalizeText(thread.displayName) !== "nuevo"
      ? thread.displayName
      : compactActorId(thread) || "Nuevo";

  const objectLabel = (() => {
    const t = String(thread.objectType || "PAGE").toUpperCase();
    if (t === "FACEBOOK") return "Marketplace";
    if (t === "WHATSAPP") return "WhatsApp";
    if (t === "INSTAGRAM") return "Instagram";
    if (t === "PAGE") return "Fanpage";
    return t;
  })();

  return (
    <div className={s.chatHeader}>
      <div className={s.chatName}>{displayTitle}</div>
      <div className="mt-2 flex items-center gap-3">
        <button
          type="button"
          onClick={onClose}
          className={s.closeButton}
          aria-label="Cerrar chat"
          title="Cerrar chat"
        >
          <Undo2 size={16} />
        </button>
        <span title={objectLabel}>
          <ChannelIcon objectType={thread.objectType} className={`h-4 w-4 ${channelClass(thread.objectType)}`} />
        </span>
        <span title={thread.attentionMode}>
          <AttentionIcon mode={thread.attentionMode} className={`h-4 w-4 ${attentionClass(thread.attentionMode)}`} />
        </span>
        <span className="text-xs font-medium text-foreground/70">
          {stageLabel(thread.threadStage)}
        </span>
        {assignedLabel && (
          <span
            className="rounded-md border border-border bg-muted px-2 py-1 text-xs font-medium text-foreground"
            title={`Asignado a ${assignedLabel}`}
          >
            {assignedLabel}
          </span>
        )}
        {assignedLabel && assignmentLabel && (
          <span
            className="rounded-md border border-border bg-muted px-2 py-1 text-xs font-medium text-foreground"
            title={`Origen de asignación: ${assignmentLabel}`}
          >
            {assignmentLabel}
          </span>
        )}
        {queueWaiting && (
          <span
            className={`rounded-md border px-2 py-1 text-xs font-medium ${
              queueAlertLevel === "critical" || queueAlertLevel === "warning"
                ? "border-border bg-muted text-foreground"
                : "border-border bg-input text-muted-foreground"
            }`}
            title="Tiempo en cola humana"
          >
            {queueAlertLevel === "critical"
              ? `Crítico ${formatQueueAge(queueAgeMs)}`
              : queueAlertLevel === "warning"
                ? `Alerta ${formatQueueAge(queueAgeMs)}`
                : `En cola ${formatQueueAge(queueAgeMs)}`}
          </span>
        )}
        {canClaim && (
          <button
            type="button"
            onClick={onClaim}
            disabled={claiming}
            className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs font-medium text-foreground hover:bg-input disabled:opacity-60"
          >
            <Hand className="h-3.5 w-3.5" />
            {claiming ? "Tomando..." : "Tomar"}
          </button>
        )}
        {canRelease && (
          <button
            type="button"
            onClick={onRelease}
            disabled={releasing}
            className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs font-medium text-foreground hover:bg-input disabled:opacity-60"
          >
            {releasing ? "Liberando..." : "Liberar"}
          </button>
        )}
        {blocked && (
          <span className="text-xs font-bold text-foreground">Bloqueado</span>
        )}
      </div>
    </div>
  );
};
