import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { CreateOfferInput, Offer, UpdateOfferInput } from "@/types/offers";
import { createOffer, deleteOffer, listOffers, updateOffer } from "@/services/offers.service";
import { hasText, norm } from "../shared";

const offersKey = ["offers", "catalog"] as const;

/** Catálogo de ofertas: listado + búsqueda + CRUD. */
export function useOffers() {
  const qc = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  const { data: rows = [], isLoading: loading, error: loadError } = useQuery({
    queryKey: offersKey,
    queryFn: listOffers,
  });

  const { mutateAsync: saveMutation, isPending: saving } = useMutation({
    mutationFn: async ({ data, editingRow }: { data: CreateOfferInput; editingRow: Offer | null }) => {
      if (editingRow) {
        const { codigo: _codigo, ...rest } = data;
        return updateOffer(editingRow.codigo, rest as UpdateOfferInput);
      }
      return createOffer(data);
    },
    onSuccess: (saved, { editingRow }) => {
      qc.setQueryData(offersKey, (prev: Offer[] = []) =>
        editingRow
          ? prev.map((r) => (r.codigo === saved.codigo ? saved : r))
          : [...prev, saved].sort((a, b) => a.codigo.localeCompare(b.codigo)),
      );
    },
  });

  const { mutateAsync: deleteMutation, isPending: deletingPending, variables: deletingCodigo } = useMutation({
    mutationFn: (codigo: string) => deleteOffer(codigo),
    onSuccess: (_r, codigo) => {
      qc.setQueryData(offersKey, (prev: Offer[] = []) => prev.filter((r) => r.codigo !== codigo));
    },
  });

  const handleSave = async (data: CreateOfferInput, editingRow: Offer | null): Promise<boolean> => {
    setError(null);
    try {
      await saveMutation({ data, editingRow });
      return true;
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Error guardando");
      return false;
    }
  };

  const handleDelete = async (codigo: string) => {
    if (!confirm(`¿Eliminar oferta "${codigo}"?`)) return;
    setError(null);
    try {
      await deleteMutation(codigo);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Error eliminando");
    }
  };

  const filteredRows = useMemo(() => {
    const q = norm(search.trim());
    if (!q) return rows;
    return rows.filter(
      (r) =>
        hasText(norm(r.codigo), q) ||
        hasText(norm(r.nombre ?? ""), q) ||
        hasText(norm(r.descripcion ?? ""), q),
    );
  }, [rows, search]);

  return {
    rows,
    loading,
    error: error ?? (loadError ? (loadError instanceof Error ? loadError.message : "Error cargando datos") : null),
    saving,
    deleting: deletingPending ? (deletingCodigo ?? null) : null,
    search,
    setSearch,
    filteredRows,
    handleSave,
    handleDelete,
  };
}
