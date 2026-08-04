import { createContext, use, useCallback, useEffect, useMemo, useState } from "react";
import { Notificacion } from "../types/Notificacion";
import { useSession } from "../context/SessionContext";
import { storage } from "../lib/storage";
import { useNotificationRealtime } from "./realtime/useNotificationRealtime";

const NotificacionContext = createContext<{
  notificaciones: Notificacion[];
  agregar: (n: Notificacion) => void;
  eliminar: (actorExternalId: string) => void;
  eliminarTodas: () => void;
  markAllRead: () => void;
  unreadCount: number;
  lastReadAt: number;
} | null>(null);

export const useNotificaciones = () => {
  const ctx = use(NotificacionContext);
  if (!ctx) throw new Error("useNotificaciones debe usarse dentro de NotificacionProvider");
  return ctx;
};

const NOTIFICATION_TTL_MS = 72 * 60 * 60 * 1000;

const toTimestamp = (value?: string) => {
  if (!value) return 0;
  const ts = new Date(value).getTime();
  return Number.isNaN(ts) ? 0 : ts;
};

const cleanupNotifications = (items: Notificacion[]) => {
  const now = Date.now();
  return items
    .filter((item) => {
      if (!item.actorExternalId) return false;
      const ts = toTimestamp(item.fecha);
      if (!ts) return false;
      return now - ts <= NOTIFICATION_TTL_MS;
    })
    .slice(0, 100);
};

const loadStored = (): Notificacion[] => {
  try {
    const raw = storage.getNotifications();
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? cleanupNotifications(parsed as Notificacion[]) : [];
  } catch {
    return [];
  }
};

const loadReadCutoff = (): number => {
  try {
    const raw = storage.getNotificationsReadCutoff();
    if (!raw) return 0;
    const n = Number(raw);
    return Number.isFinite(n) ? n : 0;
  } catch {
    return 0;
  }
};

export const NotificacionProvider = ({ children }: { children: React.ReactNode }) => {
  const { user, loading } = useSession();
  const [notificaciones, setNotificaciones] = useState<Notificacion[]>(() => loadStored());
  const [lastReadAt, setLastReadAt] = useState<number>(() => loadReadCutoff());

  const agregar = useCallback((nueva: Notificacion | Record<string, unknown>) => {
    const raw = nueva as Record<string, unknown>;
    const normalized: Notificacion = {
      actorExternalId: String(raw?.actorExternalId ?? "desconocido"),
      phone: raw?.phone ? String(raw.phone) : undefined,
      contenido: String(
        raw?.contenido ??
          raw?.contentText ??
          raw?.mensaje ??
          "Mensaje entrante"
      ),
      fecha: String(
        raw?.fecha ??
          raw?.fecha_envio ??
          raw?.timestamp ??
          new Date().toISOString()
      ),
    };

    console.log("📥 Llamando a agregar con:", normalized);
    setNotificaciones((prev) => {
      const next = cleanupNotifications([normalized, ...prev]);
      const deduped = next.filter(
        (item, idx, arr) =>
          idx ===
          arr.findIndex(
            (n) =>
              n.actorExternalId === item.actorExternalId &&
              n.contenido === item.contenido &&
              n.fecha === item.fecha
          )
      );
      return deduped.slice(0, 50);
    });
  }, []);

  useNotificationRealtime({ loading, user, onNotification: agregar });

  useEffect(() => {
    try {
      storage.setNotifications(JSON.stringify(notificaciones));
    } catch {
      // noop
    }
  }, [notificaciones]);

  useEffect(() => {
    try {
      storage.setNotificationsReadCutoff(String(lastReadAt));
    } catch {
      // noop
    }
  }, [lastReadAt]);

  const eliminar = useCallback((actorExternalId: string) => {
    setNotificaciones((prev) => prev.filter((n) => n.actorExternalId !== actorExternalId));
  }, []);

  const eliminarTodas = useCallback(() => {
    setNotificaciones([]);
  }, []);

  const markAllRead = useCallback(() => {
    setLastReadAt(Date.now());
  }, []);

  const unreadCount = useMemo(
    () => notificaciones.filter((n) => toTimestamp(n.fecha) > lastReadAt).length,
    [notificaciones, lastReadAt]
  );

  const value = useMemo(
    () => ({
      notificaciones,
      agregar,
      eliminar,
      eliminarTodas,
      markAllRead,
      unreadCount,
      lastReadAt,
    }),
    [notificaciones, agregar, eliminar, eliminarTodas, markAllRead, unreadCount, lastReadAt],
  );

  return (
    <NotificacionContext.Provider value={value}>
      {children}
    </NotificacionContext.Provider>
  );
};
