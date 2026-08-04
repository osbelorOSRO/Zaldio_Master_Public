import { useEffect } from "react";
import { connectSocket, onMetaInboxMessageNew, offMetaInboxMessageNew } from "@/services/socket";
import type { InboxRealtimePayload } from "@/modules/metaInbox/types";

interface UseMetaInboxUnreadRealtimeParams {
  enabled: boolean;
  onIncomingMessage: (payload: InboxRealtimePayload) => void;
}

const isUnreadCandidate = (payload: InboxRealtimePayload) => {
  const sessionId = typeof payload.sessionId === "string" ? payload.sessionId.trim() : "";
  if (!sessionId) return false;

  const eventKind = String(payload.eventKind || "message").toLowerCase();
  if (eventKind !== "message" && eventKind !== "postback") return false;

  const direction = String(payload.direction || payload.lastDirection || "INCOMING").toUpperCase();
  return direction !== "OUTGOING" && direction !== "OUTBOUND";
};

export function useMetaInboxUnreadRealtime({
  enabled,
  onIncomingMessage,
}: UseMetaInboxUnreadRealtimeParams) {
  useEffect(() => {
    if (!enabled) return;

    connectSocket();

    const handleMessageNew = (payload: Record<string, unknown>) => {
      const data = payload as InboxRealtimePayload;
      if (!isUnreadCandidate(data)) return;
      onIncomingMessage(data);
    };

    onMetaInboxMessageNew(handleMessageNew);

    return () => {
      offMetaInboxMessageNew(handleMessageNew);
    };
  }, [enabled, onIncomingMessage]);
}
