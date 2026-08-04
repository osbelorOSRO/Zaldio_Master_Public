import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createFcaSession,
  deleteFcaSession,
  listFcaSessions,
  updateFcaSession,
  type CreateFcaSessionInput,
  type FcaSession,
} from "@/services/fcaConfig.service";
import type { SessionField } from "../fcaShared";

const fcaSessionsKey = ["integrations", "fca", "sessions"] as const;

/** Listado de sesiones FCA + CRUD (crear, eliminar, habilitar/deshabilitar, editar campo). */
export function useFcaSessions() {
  const qc = useQueryClient();
  const [selectedKeyOverride, setSelectedKey] = useState<string | null>(null);
  const [createError, setCreateError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const { data: sessions = [], isLoading: loading, isError } = useQuery({
    queryKey: fcaSessionsKey,
    queryFn: listFcaSessions,
  });

  const error = isError ? "No se pudieron cargar las sesiones" : actionError;
  const selectedKey = selectedKeyOverride && sessions.some((r) => r.session_key === selectedKeyOverride)
    ? selectedKeyOverride
    : (sessions[0]?.session_key ?? null);

  const { mutateAsync: createMutation, isPending: creating } = useMutation({
    mutationFn: (data: CreateFcaSessionInput) => createFcaSession(data),
    onSuccess: (created) => {
      qc.setQueryData(fcaSessionsKey, (prev: FcaSession[] = []) => [...prev, created]);
    },
  });

  const { mutateAsync: deleteMutation, variables: deletingKeyVar, isPending: deletingPending } = useMutation({
    mutationFn: (sessionKey: string) => deleteFcaSession(sessionKey),
    onSuccess: (_r, sessionKey) => {
      qc.setQueryData(fcaSessionsKey, (prev: FcaSession[] = []) => prev.filter((s) => s.session_key !== sessionKey));
      if (selectedKeyOverride === sessionKey) setSelectedKey(null);
    },
  });

  const { mutateAsync: toggleMutation } = useMutation({
    mutationFn: ({ sessionKey, next }: { sessionKey: string; next: boolean }) =>
      updateFcaSession(sessionKey, { enabled: next }),
    onSuccess: (updated) => {
      qc.setQueryData(fcaSessionsKey, (prev: FcaSession[] = []) => prev.map((s) => (s.session_key === updated.session_key ? updated : s)));
    },
  });

  const { mutateAsync: fieldSaveMutation } = useMutation({
    mutationFn: ({ sessionKey, key, value }: { sessionKey: string; key: SessionField; value: string }) =>
      updateFcaSession(sessionKey, { [key]: value }),
    onSuccess: (updated) => {
      qc.setQueryData(fcaSessionsKey, (prev: FcaSession[] = []) => prev.map((s) => (s.session_key === updated.session_key ? updated : s)));
    },
  });

  const handleCreate = async (data: CreateFcaSessionInput): Promise<boolean> => {
    setCreateError(null);
    try {
      const created = await createMutation(data);
      setSelectedKey(created.session_key);
      return true;
    } catch (e: unknown) {
      setCreateError(e instanceof Error ? e.message : "Error creando la sesión");
      return false;
    }
  };

  const handleDelete = async (sessionKey: string) => {
    if (!confirm(`¿Eliminar la sesión "${sessionKey}"? Se cortará su conexión con Facebook.`)) return;
    setActionError(null);
    try {
      await deleteMutation(sessionKey);
    } catch (e: unknown) {
      setActionError(e instanceof Error ? e.message : "Error eliminando la sesión");
    }
  };

  const handleToggleEnabled = async (sessionKey: string, next: boolean) => {
    await toggleMutation({ sessionKey, next });
  };

  const handleFieldSave = async (sessionKey: string, key: SessionField, value: string) => {
    await fieldSaveMutation({ sessionKey, key, value });
  };

  return {
    sessions,
    selectedKey,
    setSelectedKey,
    loading,
    error,
    deletingKey: deletingPending ? (deletingKeyVar ?? null) : null,
    creating,
    createError,
    handleCreate,
    handleDelete,
    handleToggleEnabled,
    handleFieldSave,
  };
}
