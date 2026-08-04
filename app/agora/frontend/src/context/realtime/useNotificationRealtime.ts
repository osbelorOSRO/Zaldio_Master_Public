import { useEffect } from "react";
import { connectSocket, getSocket } from "@/services/socket";
import type { Notificacion } from "@/types/Notificacion";
import type { MeProfile } from "@/services/profileService";

interface UseNotificationRealtimeParams {
  loading: boolean;
  user: MeProfile | null;
  onNotification: (notification: Notificacion | Record<string, unknown>) => void;
}

/**
 * Adapter realtime global para las notificaciones tipo globito.
 * Traduce el evento del socket a una callback de dominio y mantiene en un
 * solo lugar el alta/baja del listener y la autorizacion del usuario.
 */
export function useNotificationRealtime({
  loading,
  user,
  onNotification,
}: UseNotificationRealtimeParams) {
  useEffect(() => {
    if (loading || !user) return;

    const handleNuevoMensaje = (data: Notificacion) => {
      onNotification(data);
      const audio = new Audio("/sound/notificacion.mp3");
      audio.play().catch(() => {});
    };

    connectSocket();
    const socket = getSocket();
    if (!socket) return;

    socket.on("nuevoMensajeGlobito", handleNuevoMensaje);
    socket.emit("conectar_usuario", {
      usuario_id: user.id,
      rol: user.rol,
    });

    return () => {
      socket.off("nuevoMensajeGlobito", handleNuevoMensaje);
    };
  }, [loading, onNotification, user]);
}
