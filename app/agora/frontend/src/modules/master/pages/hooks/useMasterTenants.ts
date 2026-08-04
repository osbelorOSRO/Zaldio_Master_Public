import { useEffect, useMemo, useState } from "react";
import type { MasterTenant } from "../../services/masterTenants.service";
import { useMasterTenantList } from "./useMasterTenantList";
import { useMasterTenantDetail } from "./useMasterTenantDetail";
import { usePhoneDraftsEditor } from "./usePhoneDraftsEditor";
import { useTenantSessionActions } from "./useTenantSessionActions";
import { useClipboardFeedback } from "./useClipboardFeedback";

/**
 * Composition root de la pagina de Tenants (master): listado + alta
 * (useMasterTenantList), detalle del tenant seleccionado + realtime de
 * sesiones WA (useMasterTenantDetail), edicion de telefonos
 * (usePhoneDraftsEditor), acciones sobre sesiones (useTenantSessionActions)
 * y feedback de copiar al portapapeles (useClipboardFeedback). `error` es
 * un banner compartido por todos los dominios, por eso vive aca y se pasa
 * hacia abajo.
 */
export function useMasterTenants() {
  const [error, setError] = useState<string | null>(null);
  const [selectedTenantId, setSelectedTenantId] = useState<string | null>(null);

  const list = useMasterTenantList({ selectedTenantId, onSelectTenant: setSelectedTenantId, setError });
  const detail = useMasterTenantDetail(selectedTenantId, setError);
  const phonesEditor = usePhoneDraftsEditor({
    phoneDrafts: detail.phoneDrafts,
    setPhoneDrafts: detail.setPhoneDrafts,
    selectedTenantId,
    setError,
    refreshDetail: detail.cargarDetalle,
  });
  const sessionActions = useTenantSessionActions({ selectedTenantId, setError, refreshDetail: detail.cargarDetalle });
  const { copiedKey, copyToClipboard } = useClipboardFeedback(setError);

  useEffect(() => { void list.cargar(); }, [list.cargar]);

  const selectedTenant = useMemo(
    () => list.items.find((item) => item.id === selectedTenantId) || null,
    [list.items, selectedTenantId],
  );

  const applyStatusAction = async (
    action: (tenantId: string) => Promise<MasterTenant>,
    tenantId: string,
  ) => {
    setError(null);
    try {
      await action(tenantId);
      await list.cargar();
      if (selectedTenantId === tenantId) {
        await detail.cargarDetalle(tenantId);
      }
    } catch (err) {
      setError((err as Error)?.message || "No se pudo actualizar el tenant");
    }
  };

  return {
    items: list.items,
    loading: list.loading,
    submitting: list.submitting,
    error,
    form: list.form,
    lastCreatedAdmin: list.lastCreatedAdmin,
    selectedTenantId,
    selectedTenant,
    selectedStatus: detail.selectedStatus,
    detailLoading: detail.detailLoading,
    savingPhones: phonesEditor.savingPhones,
    creatingSession: sessionActions.creatingSession,
    phoneDrafts: detail.phoneDrafts,
    sessionForm: sessionActions.sessionForm,
    copiedKey,
    totals: list.totals,
    sessions: detail.sessions,
    phones: detail.phones,
    runtimeUrls: detail.runtimeUrls,
    runtimeIsConfigured: detail.runtimeIsConfigured,
    cargar: list.cargar,
    cargarDetalle: detail.cargarDetalle,
    copyToClipboard,
    updateForm: list.updateForm,
    handleCreate: list.handleCreate,
    applyStatusAction,
    addPhoneDraft: phonesEditor.addPhoneDraft,
    updatePhoneDraft: phonesEditor.updatePhoneDraft,
    removePhoneDraft: phonesEditor.removePhoneDraft,
    savePhones: phonesEditor.savePhones,
    createSession: sessionActions.createSession,
    runSessionAction: sessionActions.runSessionAction,
    setSelectedTenantId,
    setLastCreatedAdmin: list.setLastCreatedAdmin,
    setSessionForm: sessionActions.setSessionForm,
  };
}
