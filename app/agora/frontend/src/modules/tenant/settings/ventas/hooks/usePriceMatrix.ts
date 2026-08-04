import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  obtenerMatrizPrecios,
  crearPrecioNivel,
  actualizarPrecioNivel,
  eliminarPrecioNivel,
} from "@/modules/tenant/settings/ventas/services/salesRecordService";
import type { PriceLevel } from "@/modules/tenant/settings/ventas/types/salesRecord";

/** Matriz de precios (nivel/rango/precio): CRUD con fila optimista local para alta. */
export function usePriceMatrix(enabled: boolean) {
  const qc = useQueryClient();
  const [editandoPrecioId, setEditandoPrecioId] = useState<number | null>(null);
  const [formPrecio, setFormPrecio] = useState<Partial<PriceLevel>>({});

  const { data: precios = [] } = useQuery({
    queryKey: ["precios"],
    queryFn: obtenerMatrizPrecios,
    enabled,
  });

  const invalidatePrecios = () => qc.invalidateQueries({ queryKey: ["precios"] });

  const { mutateAsync: guardarPrecio } = useMutation({
    mutationFn: async () => {
      if (formPrecio.price === undefined) return;
      if (editandoPrecioId === 0) {
        await crearPrecioNivel({ level: Number(formPrecio.level), range: Number(formPrecio.range), price: Number(formPrecio.price) });
      } else if (editandoPrecioId !== null) {
        await actualizarPrecioNivel(editandoPrecioId, { price: Number(formPrecio.price) });
      }
    },
    onSuccess: () => { invalidatePrecios(); setEditandoPrecioId(null); setFormPrecio({}); },
  });

  const { mutateAsync: eliminarPrecioMut } = useMutation({
    mutationFn: (id: number) => eliminarPrecioNivel(id),
    onSuccess: invalidatePrecios,
  });

  const handleAgregarPrecio = () => {
    const nuevo: PriceLevel = { id: 0, level: 1, range: 1, price: 0 };
    qc.setQueryData(["precios"], (old: PriceLevel[] = []) => [...old, nuevo]);
    setEditandoPrecioId(0);
    setFormPrecio(nuevo);
  };

  const handleEditPrecio = (p: PriceLevel) => { setEditandoPrecioId(p.id); setFormPrecio(p); };
  const handleCancelPrecio = () => {
    setEditandoPrecioId(null);
    setFormPrecio({});
    qc.setQueryData(["precios"], (old: PriceLevel[] = []) => old.filter((p) => p.id !== 0));
  };
  const handleGuardarPrecio = () => guardarPrecio();
  const handleEliminarPrecio = async (id: number) => {
    if (!confirm("¿Eliminar esta entrada de precio?")) return;
    await eliminarPrecioMut(id);
  };

  return {
    precios: precios.concat(), // copia para mutación optimista local
    editandoPrecioId,
    formPrecio,
    setFormPrecio,
    handleAgregarPrecio,
    handleEditPrecio,
    handleCancelPrecio,
    handleGuardarPrecio,
    handleEliminarPrecio,
  };
}
