import { io, Socket } from "socket.io-client";
import { env } from "@/lib/env";
import type { FcaMqttStatus } from "@/services/fcaConfig.service";

let socket: Socket | null = null;
let fcaMqttStatusBySession: Record<string, FcaMqttStatus> = {};

export const connectSocket = () => {
  if (socket) {
    if (!socket.connected && !socket.active) {
      socket.connect();
    }
    return;
  }

  socket = io(env.wsUrl, {
    withCredentials: true,
    transports: ["websocket"],
  });

  socket.on("connect", () => {
    console.log("🟢 Conectado al WebSocket con ID:", socket?.id);
  });

  socket.on("conexion_autorizada", (payload) => {
    console.log("🔐 Conexión autorizada:", payload);
  });

  socket.on("fcaMqttStatus", (payload: FcaMqttStatus) => {
    const key = payload.sessionKey || "default";
    fcaMqttStatusBySession = {
      ...fcaMqttStatusBySession,
      [key]: payload,
    };
  });

  socket.on("disconnect", () => {
    console.log("🔴 Desconectado del WebSocket");
  });

  socket.on("connect_error", (err) => {
    console.warn("⚠️ Error conectando WebSocket:", err.message);
  });

  socket.on("error", (err) => {
    console.error("🚨 Error en WebSocket:", err);
  });
};

export const onMetaInboxMessageNew = (callback: (data: Record<string, unknown>) => void) => {
  if (socket) {
    socket.on("metaInboxMessageNew", callback);
  }
};

export const offMetaInboxMessageNew = (callback?: (data: Record<string, unknown>) => void) => {
  if (socket) {
    if (callback) {
      socket.off("metaInboxMessageNew", callback);
      return;
    }
    socket.off("metaInboxMessageNew");
  }
};

export const onMetaInboxThreadUpsert = (callback: (data: Record<string, unknown>) => void) => {
  if (socket) {
    socket.on("metaInboxThreadUpsert", callback);
  }
};

export const offMetaInboxThreadUpsert = (callback?: (data: Record<string, unknown>) => void) => {
  if (socket) {
    if (callback) {
      socket.off("metaInboxThreadUpsert", callback);
      return;
    }
    socket.off("metaInboxThreadUpsert");
  }
};

export const getSocket = (): Socket | null => socket;

export const getCachedFcaMqttStatuses = (): Record<string, FcaMqttStatus> => ({
  ...fcaMqttStatusBySession,
});
