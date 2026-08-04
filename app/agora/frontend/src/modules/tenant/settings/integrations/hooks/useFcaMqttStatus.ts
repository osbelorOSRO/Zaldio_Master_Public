import { useEffect, useRef, useState } from "react";
import {
  connectSocket,
  getCachedFcaMqttStatuses,
  getSocket,
} from "@/services/socket";
import type { FcaMqttStatus } from "@/services/fcaConfig.service";

/**
 * Adapter de realtime (ver ARCHITECTURE.md Area 7): escucha el evento
 * `fcaMqttStatus` y mantiene el ultimo status recibido por session_key.
 */
export function useFcaMqttStatus() {
  const [mqttStatusBySession, setMqttStatusBySession] = useState<Record<string, FcaMqttStatus>>(
    () => getCachedFcaMqttStatuses(),
  );
  const listenerRef = useRef(false);

  useEffect(() => {
    if (listenerRef.current) return;
    connectSocket();
    setMqttStatusBySession((prev) => ({
      ...getCachedFcaMqttStatuses(),
      ...prev,
    }));
    const socket = getSocket();
    if (!socket) return;
    listenerRef.current = true;
    const onStatus = (payload: FcaMqttStatus) => {
      const key = payload.sessionKey || "default";
      setMqttStatusBySession((prev) => ({ ...prev, [key]: payload }));
    };
    socket.on("fcaMqttStatus", onStatus);
    return () => {
      socket.off("fcaMqttStatus", onStatus);
      listenerRef.current = false;
    };
  }, []);

  return mqttStatusBySession;
}
