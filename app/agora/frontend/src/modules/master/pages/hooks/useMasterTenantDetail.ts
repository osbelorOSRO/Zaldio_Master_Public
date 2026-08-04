import { useCallback, useEffect, useState } from "react";
import { getMasterTenantStatus, type MasterTenantPhone, type MasterTenantSession, type MasterTenantStatus } from "../../services/masterTenants.service";
import {
  connectWaDashboardSocket,
  disconnectWaDashboardSocket,
} from "@/modules/wa/services/waDashboard.service";
import type { PhoneDraft } from "../components/TenantPhonesPanel";

/**
 * Detalle del tenant seleccionado: status remoto + telefonos/sesiones
 * derivados + sincronizacion realtime del estado de sesiones WA (ver
 * ARCHITECTURE.md Area 7 — el socket vive aca porque solo actualiza este
 * detalle, no el listado).
 */
export function useMasterTenantDetail(selectedTenantId: string | null, setError: (message: string | null) => void) {
  const [selectedStatus, setSelectedStatus] = useState<MasterTenantStatus | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [phoneDrafts, setPhoneDrafts] = useState<PhoneDraft[]>([]);

  const cargarDetalle = useCallback(async (tenantId: string) => {
    setDetailLoading(true);
    setError(null);
    try {
      const status = await getMasterTenantStatus(tenantId);
      setSelectedStatus(status);
      setPhoneDrafts(
        status.phones.items.map((item) => ({
          id: `phone-${item.phone}`,
          phone: item.phone,
          label: item.label || "",
          sessionId: item.sessionId || "",
        })),
      );
    } catch (err) {
      setError((err as Error)?.message || "No se pudo cargar el detalle del tenant");
      setSelectedStatus(null);
      setPhoneDrafts([]);
    } finally {
      setDetailLoading(false);
    }
  }, [setError]);

  useEffect(() => {
    if (!selectedTenantId) return;
    void cargarDetalle(selectedTenantId);
  }, [cargarDetalle, selectedTenantId]);

  useEffect(() => {
    const socket = connectWaDashboardSocket();
    if (!socket) return;

    const syncTenantSessions = (payload: { items?: MasterTenantSession[] }) => {
      if (!selectedTenantId) return;
      const items = Array.isArray(payload?.items) ? payload.items : [];
      const tenantSessions = items.filter((session) => session.tenantId === selectedTenantId);

      setSelectedStatus((prev) => {
        if (!prev || prev.tenant.id !== selectedTenantId) return prev;
        return {
          ...prev,
          runtime: {
            ...prev.runtime,
            waBackend: {
              ...prev.runtime.waBackend,
              sessions: tenantSessions,
            },
          },
        };
      });
    };

    const requestSessions = () => {
      socket.emit("getSessions");
    };

    socket.on("connect", requestSessions);
    socket.on("sessions", syncTenantSessions);

    if (socket.connected) {
      requestSessions();
    }

    return () => {
      socket.off("connect", requestSessions);
      socket.off("sessions", syncTenantSessions);
      disconnectWaDashboardSocket();
    };
  }, [selectedTenantId]);

  const sessions: MasterTenantSession[] = selectedStatus?.runtime.waBackend.sessions || [];
  const phones: MasterTenantPhone[] = selectedStatus?.phones.items || [];
  const runtimeUrls = selectedStatus
    ? [
        { label: "Frontend", value: selectedStatus.tenant.runtime.frontendPublicUrl, help: "URL pública del frontend que carga este tenant." },
        { label: "WebSocket", value: selectedStatus.tenant.runtime.websocketPublicUrl, help: "URL pública del socket del tenant." },
        { label: "WA público", value: selectedStatus.tenant.runtime.waPublicUrl, help: "URL pública de WA asociada al tenant." },
      ].filter((item) => Boolean(item.value?.trim()))
    : [];
  const runtimeIsConfigured =
    Boolean(selectedStatus?.tenant.backendUrl?.trim()) ||
    runtimeUrls.length > 0 ||
    Boolean(selectedStatus?.runtime.backend.configured) ||
    Boolean(selectedStatus?.runtime.waBackend.configured);

  return {
    selectedStatus,
    detailLoading,
    phoneDrafts,
    setPhoneDrafts,
    cargarDetalle,
    sessions,
    phones,
    runtimeUrls,
    runtimeIsConfigured,
  };
}
