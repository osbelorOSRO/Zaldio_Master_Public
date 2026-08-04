import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  obtenerCatalogo,
  crearOferta,
  actualizarOferta,
  eliminarOferta,
} from "@/modules/tenant/settings/ventas/services/salesRecordService";
import type { Offer, ModalidadVenta } from "@/modules/tenant/settings/ventas/types/salesRecord";

/** Catálogo de ofertas (código/modalidad/nivel/puntos): CRUD con fila optimista local para alta. */
export function useOffersCatalog(enabled: boolean) {
  const qc = useQueryClient();
  const [editandoCatId, setEditandoCatId] = useState<number | null>(null);
  const [formCat, setFormCat] = useState<Partial<Offer>>({});

  const { data: catalogo = [] } = useQuery({
    queryKey: ["catalogo"],
    queryFn: obtenerCatalogo,
    enabled,
  });

  const invalidateCatalogo = () => qc.invalidateQueries({ queryKey: ["catalogo"] });

  const { mutateAsync: guardarCat } = useMutation({
    mutationFn: async () => {
      if (!formCat.code || !formCat.modality || !formCat.level || formCat.points === undefined) return;
      if (editandoCatId === 0) {
        await crearOferta({ code: formCat.code, modality: formCat.modality as ModalidadVenta, level: Number(formCat.level), points: Number(formCat.points) });
      } else if (editandoCatId !== null) {
        await actualizarOferta(editandoCatId, { level: Number(formCat.level), points: Number(formCat.points) });
      }
    },
    onSuccess: () => { invalidateCatalogo(); setEditandoCatId(null); setFormCat({}); },
  });

  const { mutateAsync: eliminarCatMut } = useMutation({
    mutationFn: (id: number) => eliminarOferta(id),
    onSuccess: invalidateCatalogo,
  });

  const handleAgregarCat = () => {
    const nuevo: Offer = { id: 0, code: "", modality: "POST_A_POST", level: 5, points: "1" };
    qc.setQueryData(["catalogo"], (old: Offer[] = []) => [...old, nuevo]);
    setEditandoCatId(0);
    setFormCat(nuevo);
  };

  const handleEditCat = (o: Offer) => { setEditandoCatId(o.id); setFormCat(o); };
  const handleCancelCat = () => {
    setEditandoCatId(null);
    setFormCat({});
    qc.setQueryData(["catalogo"], (old: Offer[] = []) => old.filter((o) => o.id !== 0));
  };
  const handleGuardarCat = () => guardarCat();
  const handleEliminarCat = async (id: number) => {
    if (!confirm("¿Eliminar esta oferta del catálogo?")) return;
    await eliminarCatMut(id);
  };

  return {
    catalogo: catalogo.concat(), // copia para mutación optimista local
    editandoCatId,
    formCat,
    setFormCat,
    handleAgregarCat,
    handleEditCat,
    handleCancelCat,
    handleGuardarCat,
    handleEliminarCat,
  };
}
