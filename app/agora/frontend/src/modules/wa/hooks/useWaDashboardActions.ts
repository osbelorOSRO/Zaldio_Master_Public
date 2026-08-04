import { useMemo } from "react";
import { ensureWaDashboardConnected, getWaDashboardSocket } from "../services/waDashboard.service";

/** Comandos que emiten eventos al socket del panel WA (no leen su propio estado; delegan en el socket global). */
export function useWaDashboardActions(sessionId: string | undefined, selectedSessionId: string | null) {
  return useMemo(() => {
    return {
      generarQr: () => {
        const socket = getWaDashboardSocket();
        ensureWaDashboardConnected(socket);
        socket?.emit("generateQR");
      },
      reiniciar: () => {
        const socket = getWaDashboardSocket();
        ensureWaDashboardConnected(socket);
        socket?.emit("restart");
      },
      cerrarSesion: () => {
        const socket = getWaDashboardSocket();
        ensureWaDashboardConnected(socket);
        socket?.emit("logout");
      },
      setAutomationPaused: (paused: boolean) => {
        const socket = getWaDashboardSocket();
        ensureWaDashboardConnected(socket);
        socket?.emit("setAutomationPaused", { paused, sessionId: sessionId ?? selectedSessionId ?? undefined });
      },
      refrescarStats: () => {
        const socket = getWaDashboardSocket();
        ensureWaDashboardConnected(socket);
        if (sessionId) {
          socket?.emit("selectSession", { sessionId });
        }
        socket?.emit("getSessions");
        socket?.emit("getStats");
        socket?.emit("getEstado");
      },
      seleccionarSesion: (nextSessionId: string) => {
        const socket = getWaDashboardSocket();
        ensureWaDashboardConnected(socket);
        socket?.emit("selectSession", { sessionId: nextSessionId });
      },
    };
  }, [selectedSessionId, sessionId]);
}
