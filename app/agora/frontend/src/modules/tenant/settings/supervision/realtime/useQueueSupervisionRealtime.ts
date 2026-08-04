import { useEffect, useRef } from "react";
import { connectSocket, getSocket } from "@/services/socket";

interface UseQueueSupervisionRealtimeParams {
  onThreadUpsert: () => void;
}

/**
 * Adapter realtime de supervision: cualquier upsert de thread refresca el
 * snapshot de cola humana.
 */
export function useQueueSupervisionRealtime({
  onThreadUpsert,
}: UseQueueSupervisionRealtimeParams) {
  const handlerRef = useRef(onThreadUpsert);

  useEffect(() => {
    handlerRef.current = onThreadUpsert;
  }, [onThreadUpsert]);

  useEffect(() => {
    connectSocket();
    const socket = getSocket();
    if (!socket) return;

    const handleThreadUpsert = () => handlerRef.current();

    socket.on("metaInboxThreadUpsert", handleThreadUpsert);
    return () => {
      socket.off("metaInboxThreadUpsert", handleThreadUpsert);
    };
  }, []);
}
