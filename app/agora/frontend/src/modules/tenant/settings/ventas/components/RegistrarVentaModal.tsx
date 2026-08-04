import React, { useEffect, useState } from "react";
import { X, Search, Link2, Link2Off, Lock } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { CreateSaleDto, ModalidadVenta } from "@/modules/tenant/settings/ventas/types/salesRecord";
import type { Usuario } from "@/modules/tenant/settings/access/types/usuario";
import { MODALIDADES, MODALIDAD_LABELS } from "@/modules/tenant/settings/ventas/types/salesRecord";
import { buscarLeadsGanados, cerrarLead } from "@/modules/tenant/settings/ventas/services/salesRecordService";
import { MODAL_INPUT_CLS, MODAL_SELECT_CLS } from "../constants";

interface Props {
  form: CreateSaleDto;
  vendedores: Usuario[];
  cargando: boolean;
  onFormChange: (patch: Partial<CreateSaleDto>) => void;
  onGuardar: () => void;
  onClose: () => void;
}

export const RegistrarVentaModal: React.FC<Props> = ({
  form,
  vendedores,
  cargando,
  onFormChange,
  onGuardar,
  onClose,
}) => {
  const handleClose = () => { onClose(); };

  const queryClient = useQueryClient();
  const [leadInput, setLeadInput] = useState("");
  const [leadSearch, setLeadSearch] = useState("");
  const [leadDisplay, setLeadDisplay] = useState<string | null>(null);

  useEffect(() => {
    const t = window.setTimeout(() => setLeadSearch(leadInput.trim()), 280);
    return () => window.clearTimeout(t);
  }, [leadInput]);

  const { data: leadResults = [], isFetching: buscandoLead } = useQuery({
    queryKey: ["leadsGanados", leadSearch],
    queryFn: () => buscarLeadsGanados(leadSearch),
    enabled: leadSearch.length >= 2,
  });

  const { mutate: ejecutarCierre, isPending: cerrando } = useMutation({
    mutationFn: (sessionId: string) => cerrarLead(sessionId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["leadsGanados"] });
    },
  });

  const handleSeleccionarLead = (lead: { sessionId: string; displayName: string; rut: string | null; phone: string | null }) => {
    onFormChange({
      session_id: lead.sessionId,
      run: form.run || (lead.rut ?? ""),
      full_name: form.full_name || lead.displayName,
      phone: form.phone || (lead.phone ?? ""),
    });
    setLeadDisplay(`${lead.displayName}${lead.rut ? ` — ${lead.rut}` : ""}`);
    setLeadInput("");
    setLeadSearch("");
  };

  const handleQuitarLead = () => {
    onFormChange({ session_id: null });
    setLeadDisplay(null);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div className="w-full max-w-xl rounded-2xl border border-border bg-card shadow-2xl">
        <div className="flex items-center justify-between border-b border-border px-6 py-4">
          <h3 className="text-sm font-bold uppercase tracking-[0.2em] text-primary">Registrar venta</h3>
          <button type="button" onClick={handleClose} className="text-muted-foreground hover:text-foreground transition" aria-label="Cerrar">
            <X size={18} />
          </button>
        </div>

        <div className="px-6 py-5 space-y-4 overflow-y-auto max-h-[70vh]">
          <div className="space-y-1">
            <span className="block text-xs uppercase tracking-wider text-muted-foreground">Lead ganado (opcional)</span>

            {form.session_id ? (
              <div className="flex items-center justify-between gap-2 rounded-lg border border-primary/40 bg-primary/10 px-3 py-2 text-sm">
                <span className="flex items-center gap-2 text-foreground">
                  <Link2 size={14} className="text-primary" />
                  {leadDisplay ?? form.session_id}
                </span>
                <button aria-label="Quitar vínculo" type="button" onClick={handleQuitarLead} className="text-muted-foreground hover:text-foreground transition" title="Quitar vínculo">
                  <Link2Off size={14} />
                </button>
              </div>
            ) : (
              <div className="relative">
                <div className="relative">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <input
                    className={`${MODAL_INPUT_CLS} pl-8`}
                    placeholder="Buscar por RUT, nombre o teléfono…"
                    value={leadInput}
                    onChange={(e) => setLeadInput(e.target.value)}
                    aria-label="Buscar lead ganado"
                  />
                </div>
                {leadSearch.length >= 2 && (
                  <div className="absolute z-10 mt-1 max-h-48 w-full overflow-y-auto rounded-lg border border-border bg-popover shadow-xl">
                    {buscandoLead && (
                      <div className="px-3 py-2 text-xs text-muted-foreground">Buscando…</div>
                    )}
                    {!buscandoLead && leadResults.length === 0 && (
                      <div className="px-3 py-2 text-xs text-muted-foreground">Sin leads ganados que coincidan</div>
                    )}
                    {leadResults.map((lead) => (
                      <div key={lead.sessionId} className="flex items-center gap-1 px-3 py-2 transition hover:bg-muted">
                        <button
                          type="button"
                          onClick={() => handleSeleccionarLead(lead)}
                          disabled={lead.isClosed}
                          className="flex flex-1 flex-col items-start gap-0.5 text-left text-sm disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          <span className="text-foreground">{lead.displayName}</span>
                          <span className="text-xs text-muted-foreground">
                            {lead.rut ?? "Sin RUT"}
                            {lead.isClosed && " · lead cerrado"}
                            {!lead.isClosed && lead.hasSales && " · tiene ventas registradas"}
                          </span>
                        </button>
                        {!lead.isClosed && lead.hasSales && (
                          <button aria-label="Cerrar lead"
                            type="button"
                            title="Cerrar lead"
                            disabled={cerrando}
                            onClick={() => ejecutarCierre(lead.sessionId)}
                            className="ml-1 shrink-0 rounded p-1 text-muted-foreground transition hover:bg-muted hover:text-foreground disabled:opacity-40"
                          >
                            <Lock size={12} />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1">
              <label className="text-xs uppercase tracking-wider text-muted-foreground" htmlFor="venta-1">Fecha</label>
              <input id="venta-1" type="date" className={MODAL_INPUT_CLS} value={form.fecha} onChange={(e) => onFormChange({ fecha: e.target.value })} />
            </div>
            <div className="space-y-1">
              <label className="text-xs uppercase tracking-wider text-muted-foreground" htmlFor="venta-2">Modalidad</label>
              <select id="venta-2" className={MODAL_SELECT_CLS} value={form.modality} onChange={(e) => onFormChange({ modality: e.target.value as ModalidadVenta })}>
                {MODALIDADES.map((m) => <option key={m} value={m}>{MODALIDAD_LABELS[m]}</option>)}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs uppercase tracking-wider text-muted-foreground" htmlFor="venta-3">Código oferta</label>
              <input id="venta-3" className={MODAL_INPUT_CLS} placeholder="4FU" value={form.offers_code} onChange={(e) => onFormChange({ offers_code: e.target.value.toUpperCase() })} />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs uppercase tracking-wider text-muted-foreground" htmlFor="venta-4">Vendedor</label>
            <select id="venta-4"
              className={MODAL_SELECT_CLS}
              value={form.seller_user_id ?? ""}
              onChange={(e) =>
                onFormChange({
                  seller_user_id: e.target.value ? Number(e.target.value) : null,
                })
              }
            >
              <option value="">Usuario autenticado</option>
              {vendedores.reduce<React.ReactNode[]>((acc, v) => {
                if (v.estado !== "activo") return acc;
                const nombre = [v.nombre, v.apellido].filter(Boolean).join(" ") || v.username;
                acc.push(
                  <option key={v.id} value={v.id}>
                    {nombre} ({v.username})
                  </option>,
                );
                return acc;
              }, [])}
            </select>
            <p className="text-[11px] text-muted-foreground">
              Si no seleccionas vendedor, la venta queda atribuida al usuario que la registra.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs uppercase tracking-wider text-muted-foreground" htmlFor="venta-5">RUN</label>
              <input id="venta-5" className={MODAL_INPUT_CLS} placeholder="12345678-9" value={form.run} onChange={(e) => onFormChange({ run: e.target.value })} />
            </div>
            <div className="space-y-1">
              <label className="text-xs uppercase tracking-wider text-muted-foreground" htmlFor="venta-6">Nombre completo</label>
              <input id="venta-6" className={MODAL_INPUT_CLS} placeholder="Juan Pérez" value={form.full_name} onChange={(e) => onFormChange({ full_name: e.target.value })} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs uppercase tracking-wider text-muted-foreground" htmlFor="venta-7">Teléfono</label>
              <input id="venta-7" className={MODAL_INPUT_CLS} placeholder="912345678" value={form.phone} onChange={(e) => onFormChange({ phone: e.target.value })} />
            </div>
            <div className="space-y-1">
              <label className="text-xs uppercase tracking-wider text-muted-foreground" htmlFor="venta-8">N° Contrato</label>
              <input id="venta-8" className={MODAL_INPUT_CLS} placeholder="C-001" value={form.contract_number} onChange={(e) => onFormChange({ contract_number: e.target.value })} />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs uppercase tracking-wider text-muted-foreground" htmlFor="venta-9">Dirección</label>
            <input id="venta-9" className={MODAL_INPUT_CLS} placeholder="Av. Principal 123" value={form.address} onChange={(e) => onFormChange({ address: e.target.value })} />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1">
              <label className="text-xs uppercase tracking-wider text-muted-foreground" htmlFor="venta-10">Ciudad</label>
              <input id="venta-10" className={MODAL_INPUT_CLS} placeholder="Santiago" value={form.city} onChange={(e) => onFormChange({ city: e.target.value })} />
            </div>
            <div className="space-y-1">
              <label className="text-xs uppercase tracking-wider text-muted-foreground" htmlFor="venta-11">Provincia</label>
              <input id="venta-11" className={MODAL_INPUT_CLS} placeholder="Santiago" value={form.province} onChange={(e) => onFormChange({ province: e.target.value })} />
            </div>
            <div className="space-y-1">
              <label className="text-xs uppercase tracking-wider text-muted-foreground" htmlFor="venta-12">País</label>
              <input id="venta-12" className={MODAL_INPUT_CLS} placeholder="Chile" value={form.country} onChange={(e) => onFormChange({ country: e.target.value })} />
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t border-border px-6 py-4">
          <button type="button" onClick={handleClose} className="rounded-xl border border-border bg-input px-4 py-2 text-sm text-muted-foreground transition hover:text-foreground">
            Cancelar
          </button>
          <button type="button" onClick={onGuardar} disabled={cargando} className="rounded-xl bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90 transition disabled:opacity-50">
            {cargando ? "Guardando…" : "Registrar"}
          </button>
        </div>
      </div>
    </div>
  );
};
