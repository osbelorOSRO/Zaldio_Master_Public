import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  CreateStageTemplateInput,
  StageTemplate,
  UpdateStageTemplateInput,
} from "@/types/stageTemplates";
import {
  createStageTemplate,
  deleteStageTemplate,
  listStageTemplates,
  updateStageTemplate,
} from "@/services/stageTemplates.service";

const stageTemplatesKeys = {
  all: () => ["stageTemplates"] as const,
  list: (filter: string) => ["stageTemplates", filter] as const,
};

/** Catálogo de stage templates: listado + filtro server-side debounced + CRUD. */
export function useStageTemplates() {
  const qc = useQueryClient();
  const [filter, setFilter] = useState("");
  const [filterInput, setFilterInput] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);
  const filterRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const { data: rows = [], isLoading: loading, error: queryError } = useQuery({
    queryKey: stageTemplatesKeys.list(filter),
    queryFn: () => listStageTemplates(filter.trim() || undefined),
  });

  const error = queryError
    ? (queryError instanceof Error ? queryError.message : "Error cargando datos")
    : actionError;

  const handleFilterChange = (val: string) => {
    setFilterInput(val);
    if (filterRef.current) clearTimeout(filterRef.current);
    filterRef.current = setTimeout(() => {
      setFilter(val);
    }, 400);
  };

  const { mutateAsync: saveMutation, isPending: saving } = useMutation({
    mutationFn: ({ data, editingRow }: { data: CreateStageTemplateInput; editingRow: StageTemplate | null }) =>
      editingRow
        ? updateStageTemplate(editingRow.id, data as UpdateStageTemplateInput)
        : createStageTemplate(data),
    onSuccess: (saved, { editingRow }) => {
      qc.setQueryData(stageTemplatesKeys.list(filter), (prev: StageTemplate[] = []) =>
        editingRow ? prev.map((r) => (r.id === saved.id ? saved : r)) : [...prev, saved],
      );
    },
  });

  const { mutateAsync: deleteMutation, variables: deletingId, isPending: deletingPending } = useMutation({
    mutationFn: (id: string) => deleteStageTemplate(id),
    onSuccess: (_r, id) => {
      qc.setQueryData(stageTemplatesKeys.list(filter), (prev: StageTemplate[] = []) => prev.filter((r) => r.id !== id));
    },
  });

  const handleSave = async (
    data: CreateStageTemplateInput,
    editingRow: StageTemplate | null,
  ): Promise<boolean> => {
    setActionError(null);
    try {
      await saveMutation({ data, editingRow });
      return true;
    } catch (e: unknown) {
      setActionError(e instanceof Error ? e.message : "Error guardando");
      return false;
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("¿Eliminar este template?")) return;
    setActionError(null);
    try {
      await deleteMutation(id);
    } catch (e: unknown) {
      setActionError(e instanceof Error ? e.message : "Error eliminando");
    }
  };

  return {
    rows,
    loading,
    error,
    filter,
    filterInput,
    saving,
    deleting: deletingPending ? (deletingId ?? null) : null,
    handleFilterChange,
    handleSave,
    handleDelete,
  };
}
