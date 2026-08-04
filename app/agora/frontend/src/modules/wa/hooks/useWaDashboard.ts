import { useEffect, useState } from "react";
import {
  disconnectWaDashboardSocket,
  ensureWaDashboardConnected,
  getWaDashboardEndpoint,
  getWaDashboardSocket,
} from "../services/waDashboard.service";
import { useWaDashboardActions } from "./useWaDashboardActions";

type WaEstado = {
  conexion?: string;
  numero?: string | null;
  ultimaConexion?: string | null;
  connectedSince?: string | null;
  connectedDurationMs?: number;
  ultimoMensaje?: string | null;
};

type WaStats = {
  mensajesRecibidos?: number;
  mensajesEnviados?: number;
  uptime?: number;
  ultimoMensaje?: string | null;
};

type WaConfig = {
  automationPaused?: boolean;
};

export type WaDashboardLog = {
  id: string;
  type: "info" | "success" | "warning" | "error";
  message: string;
  timestamp: string;
};

export type WaSocketPhase =
  | "idle"
  | "connecting"
  | "connected"
  | "reconnecting"
  | "disconnected";

type WaSessionItem = {
  sessionId: string;
  tenantId?: string | null;
  authFolder?: string;
  started?: boolean;
  phase?: string;
  isDefault?: boolean;
  health?: WaEstado;
};

const makeLog = (
  message: string,
  type: WaDashboardLog["type"] = "info"
): WaDashboardLog => ({
  id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
  message,
  type,
  timestamp: new Date().toISOString(),
});

export function useWaDashboard(sessionId?: string) {
  const [estado, setEstado] = useState<WaEstado | null>(null);
  const [stats, setStats] = useState<WaStats | null>(null);
  const [config, setConfig] = useState<WaConfig | null>(null);
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(sessionId ?? null);
  const [sessions, setSessions] = useState<WaSessionItem[]>([]);
  const [qrImage, setQrImage] = useState<string | null>(null);
  const [qrData, setQrData] = useState<string | null>(null);
  const [qrStatus, setQrStatus] = useState<{ status: string; message: string } | null>(null);
  const [logs, setLogs] = useState<WaDashboardLog[]>([]);
  const [connected, setConnected] = useState(false);
  const available = getWaDashboardEndpoint() !== null;
  const [socketPhase, setSocketPhase] = useState<WaSocketPhase>("idle");
  const [reconnectAttempt, setReconnectAttempt] = useState(0);
  const [lastSyncAt, setLastSyncAt] = useState<string | null>(null);

  useEffect(() => {
    const socket = getWaDashboardSocket();

    if (!socket) {
      return;
    }

    const addLog = (message: string, type: WaDashboardLog["type"] = "info") => {
      setLogs((prev) => [makeLog(message, type), ...prev].slice(0, 24));
    };

    const onConnect = () => {
      setConnected(true);
      setSocketPhase("connected");
      setReconnectAttempt(0);
      if (sessionId) {
        socket.emit("selectSession", { sessionId });
      }
      socket.emit("getSessions");
      socket.emit("getStats");
      socket.emit("getEstado");
      addLog("Conexion al panel WA establecida", "success");
    };

    const onDisconnect = (reason?: string) => {
      setConnected(false);
      setSocketPhase(reason === "io client disconnect" ? "disconnected" : "reconnecting");
      addLog("Conexion al panel WA cerrada", "warning");
    };

    const onConnectError = (error: unknown) => {
      setConnected(false);
      setSocketPhase("reconnecting");
      addLog(`Error de conexion socket WA: ${(error as { message?: string })?.message ?? "desconocido"}`, "warning");
    };

    const onEstado = (payload: WaEstado) => {
      setEstado(payload);
      setLastSyncAt(new Date().toISOString());
    };

    const onStats = (payload: WaStats) => {
      setStats(payload);
      setLastSyncAt(new Date().toISOString());
    };

    const onConfig = (payload: WaConfig) => {
      setConfig(payload);
    };

    const onSessionSelected = (payload: { sessionId?: string | null }) => {
      setSelectedSessionId(payload?.sessionId ?? null);
    };

    const onSessions = (payload: { items?: WaSessionItem[] }) => {
      setSessions(Array.isArray(payload?.items) ? payload.items : []);
    };

    const onQrImage = (payload: string) => {
      setQrImage(payload);
      setQrData(null);
      addLog("QR de vinculacion actualizado", "success");
    };

    const onQrData = (payload: string | null) => {
      setQrData(payload);
      if (!payload) {
        setQrImage(null);
      }
    };

    const onQrStatus = (payload: { status: string; message: string }) => {
      setQrStatus(payload);
      addLog(payload.message, payload.status === "error" ? "error" : payload.status === "success" ? "success" : "info");
    };

    const manager = socket.io;
    const onReconnectAttempt = (attempt: number) => {
      setReconnectAttempt(attempt);
      setSocketPhase("reconnecting");
    };
    const onReconnect = () => {
      setReconnectAttempt(0);
      setSocketPhase("connected");
    };
    const onReconnectError = () => {
      setSocketPhase("reconnecting");
    };

    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    socket.on("connect_error", onConnectError);
    socket.on("estadoCompleto", onEstado);
    socket.on("stats", onStats);
    socket.on("config", onConfig);
    socket.on("sessionSelected", onSessionSelected);
    socket.on("sessions", onSessions);
    socket.on("qrImage", onQrImage);
    socket.on("qrData", onQrData);
    socket.on("qrStatus", onQrStatus);

    manager.on("reconnect_attempt", onReconnectAttempt);
    manager.on("reconnect", onReconnect);
    manager.on("reconnect_error", onReconnectError);

    // Conectamos después de registrar listeners para no perder `estadoCompleto`.
    setSocketPhase("connecting");
    ensureWaDashboardConnected(socket);

    if (socket.connected) {
      onConnect();
    }

    return () => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      socket.off("connect_error", onConnectError);
      socket.off("estadoCompleto", onEstado);
      socket.off("stats", onStats);
      socket.off("config", onConfig);
      socket.off("sessionSelected", onSessionSelected);
      socket.off("sessions", onSessions);
      socket.off("qrImage", onQrImage);
      socket.off("qrData", onQrData);
      socket.off("qrStatus", onQrStatus);
      manager.off("reconnect_attempt", onReconnectAttempt);
      manager.off("reconnect", onReconnect);
      manager.off("reconnect_error", onReconnectError);
      // Forzamos reconexión al volver al módulo para asegurar `estadoCompleto` inicial.
      disconnectWaDashboardSocket();
    };
  }, [sessionId]);

  const acciones = useWaDashboardActions(sessionId, selectedSessionId);

  return {
    estado,
    stats,
    config,
    selectedSessionId,
    sessions,
    qrImage,
    qrData,
    qrStatus,
    logs,
    connected,
    available,
    socketPhase,
    reconnectAttempt,
    lastSyncAt,
    ...acciones,
  };
}
