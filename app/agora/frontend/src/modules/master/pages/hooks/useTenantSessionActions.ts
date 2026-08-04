import { useState } from "react";
import {
  createMasterTenantSession,
  deleteMasterTenantSession,
  runMasterTenantSessionCommand,
} from "../../services/masterTenants.service";
import { emptySessionForm } from "../components/helpers";

interface UseTenantSessionActionsParams {
  selectedTenantId: string | null;
  setError: (message: string | null) => void;
  refreshDetail: (tenantId: string) => Promise<void>;
}

/** Alta de sesiones WA del tenant seleccionado + comandos sobre sesiones existentes. */
export function useTenantSessionActions({ selectedTenantId, setError, refreshDetail }: UseTenantSessionActionsParams) {
  const [sessionForm, setSessionForm] = useState(emptySessionForm);
  const [creatingSession, setCreatingSession] = useState(false);

  const createSession = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedTenantId) return;
    setCreatingSession(true);
    setError(null);
    try {
      await createMasterTenantSession(selectedTenantId, {
        sessionId: sessionForm.sessionId,
        authFolder: sessionForm.authFolder || undefined,
        label: sessionForm.label || undefined,
        start: sessionForm.start,
      });
      setSessionForm(emptySessionForm);
      await refreshDetail(selectedTenantId);
    } catch (err) {
      setError((err as Error)?.message || "No se pudo crear la sesión");
    } finally {
      setCreatingSession(false);
    }
  };

  const runSessionAction = async (
    sessionId: string,
    command: "start" | "restart" | "logout" | "delete",
  ) => {
    if (!selectedTenantId) return;
    setError(null);
    try {
      if (command === "delete") {
        await deleteMasterTenantSession(selectedTenantId, sessionId);
      } else {
        await runMasterTenantSessionCommand(selectedTenantId, sessionId, command);
      }
      await refreshDetail(selectedTenantId);
    } catch (err) {
      setError((err as Error)?.message || "No se pudo ejecutar la acción sobre la sesión");
    }
  };

  return {
    sessionForm,
    setSessionForm,
    creatingSession,
    createSession,
    runSessionAction,
  };
}
