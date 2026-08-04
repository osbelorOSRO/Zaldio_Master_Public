import { useRef, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  obtenerVentas,
  crearVenta,
  actualizarVenta,
  eliminarVenta,
  obtenerPuntosMes,
  importarVentasCSV,
  type BulkImportResult,
} from "@/modules/tenant/settings/ventas/services/salesRecordService";
import type { SaleRecord, CreateSaleDto } from "@/modules/tenant/settings/ventas/types/salesRecord";
import { FORM_INICIAL } from "../constants";

/** Ventas del mes en vista: listado + puntos + navegacion mensual + CRUD + import CSV. */
export function useVentasRecords() {
  const qc = useQueryClient();
  const now = new Date();

  const [viewYear, setViewYear] = useState(() => now.getFullYear());
  const [viewMonth, setViewMonth] = useState(now.getMonth() + 1);
  const [editandoVentaId, setEditandoVentaId] = useState<number | null>(null);
  const [formVenta, setFormVenta] = useState<Partial<SaleRecord>>({});
  const [modalVenta, setModalVenta] = useState(false);
  const [nuevaVenta, setNuevaVenta] = useState<CreateSaleDto>(FORM_INICIAL);
  const [resultadoImport, setResultadoImport] = useState<BulkImportResult | null>(null);
  const csvInputRef = useRef<HTMLInputElement>(null);

  const { data: ventas = [] } = useQuery({
    queryKey: ["ventas", viewYear, viewMonth],
    queryFn: () => obtenerVentas(viewYear, viewMonth),
  });

  const { data: puntos = null } = useQuery({
    queryKey: ["puntos", viewYear, viewMonth],
    queryFn: () => obtenerPuntosMes(viewYear, viewMonth),
  });

  const goPrev = () => {
    if (viewMonth === 1) { setViewYear((y) => y - 1); setViewMonth(12); }
    else setViewMonth((m) => m - 1);
  };

  const goNext = () => {
    if (viewMonth === 12) { setViewYear((y) => y + 1); setViewMonth(1); }
    else setViewMonth((m) => m + 1);
  };

  const invalidateVentas = () => qc.invalidateQueries({ queryKey: ["ventas", viewYear, viewMonth] });
  const invalidatePuntos = () => qc.invalidateQueries({ queryKey: ["puntos", viewYear, viewMonth] });

  const { mutateAsync: guardarVenta, isPending: guardandoVenta } = useMutation({
    mutationFn: () => actualizarVenta(editandoVentaId!, {
      run: formVenta.run, full_name: formVenta.full_name, phone: formVenta.phone,
      address: formVenta.address, city: formVenta.city, province: formVenta.province,
      country: formVenta.country, contract_number: formVenta.contract_number,
      seller_user_id: formVenta.seller_user_id ?? null,
    }),
    onSuccess: () => { invalidateVentas(); setEditandoVentaId(null); setFormVenta({}); },
  });

  const { mutateAsync: eliminarVentaMut } = useMutation({
    mutationFn: (id: number) => eliminarVenta(id),
    onSuccess: () => { invalidateVentas(); invalidatePuntos(); },
  });

  const { mutateAsync: crearVentaMut, isPending: cargandoVenta } = useMutation({
    mutationFn: () => crearVenta(nuevaVenta),
    onSuccess: () => {
      invalidateVentas();
      invalidatePuntos();
      setModalVenta(false);
      setNuevaVenta(FORM_INICIAL);
    },
  });

  const { mutateAsync: importarCSV, isPending: importando } = useMutation({
    mutationFn: (file: File) => importarVentasCSV(file),
    onSuccess: (result) => {
      setResultadoImport(result);
      invalidateVentas();
      invalidatePuntos();
    },
  });

  const handleEditVenta = (v: SaleRecord) => { setEditandoVentaId(v.id); setFormVenta(v); };
  const handleCancelVenta = () => { setEditandoVentaId(null); setFormVenta({}); };
  const handleGuardarVenta = () => guardarVenta();

  const handleEliminarVenta = async (id: number) => {
    if (!confirm("¿Eliminar esta venta? Se recalcularán los puntos del mes.")) return;
    await eliminarVentaMut(id);
  };

  const handleCrearVenta = async () => {
    const required: (keyof CreateSaleDto)[] = [
      "fecha", "run", "full_name", "phone", "address", "city", "province", "country", "contract_number", "modality", "offers_code",
    ];
    if (required.some((k) => !nuevaVenta[k])) { alert("Completa todos los campos obligatorios."); return; }
    try {
      await crearVentaMut();
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message ?? "Error al registrar la venta.";
      alert(Array.isArray(msg) ? msg.join("\n") : msg);
    }
  };

  const handleImportCSV = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";
    setResultadoImport(null);
    try { await importarCSV(file); }
    catch (err) { alert(err instanceof Error ? err.message : "Error al importar el archivo"); }
  };

  return {
    viewYear,
    viewMonth,
    ventas,
    puntos,
    editandoVentaId,
    formVenta,
    setFormVenta,
    modalVenta,
    setModalVenta,
    nuevaVenta,
    setNuevaVenta,
    cargandoVenta,
    guardandoVenta,
    importando,
    resultadoImport,
    setResultadoImport,
    csvInputRef,
    goPrev,
    goNext,
    handleEditVenta,
    handleCancelVenta,
    handleGuardarVenta,
    handleEliminarVenta,
    handleCrearVenta,
    handleImportCSV,
  };
}
