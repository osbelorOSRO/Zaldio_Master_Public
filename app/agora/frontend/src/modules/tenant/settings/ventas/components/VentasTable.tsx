import React, { useMemo, useState } from "react";
import { Loader2, Pencil, Save, Search, Trash2, X } from "lucide-react";
import type { SaleRecord } from "@/modules/tenant/settings/ventas/types/salesRecord";
import type { Usuario } from "@/modules/tenant/settings/access/types/usuario";
import { MODALIDAD_LABELS } from "@/modules/tenant/settings/ventas/types/salesRecord";
import { INPUT_CLS } from "../constants";
import { formatFecha, formatPrecio } from "../utils";
import { useColumnVisibility } from "@/hooks/useColumnVisibility";
import { ColumnPicker } from "@/components/ColumnPicker";

interface Props {
  ventas: SaleRecord[];
  vendedores: Usuario[];
  mesNombre: string;
  editandoId: number | null;
  form: Partial<SaleRecord>;
  onFormChange: (patch: Partial<SaleRecord>) => void;
  onEdit: (v: SaleRecord) => void;
  onCancel: () => void;
  onGuardar: () => void;
  onEliminar: (id: number) => void;
  guardando: boolean;
}

const COLUMNS = [
  { key: "fecha",     label: "Fecha",       locked: false },
  { key: "run",       label: "RUN",         locked: false },
  { key: "nombre",    label: "Nombre",      locked: true },
  { key: "vendedor",  label: "Vendedor",    locked: false },
  { key: "telefono",  label: "Teléfono",    locked: false },
  { key: "ciudad",    label: "Ciudad",      locked: false },
  { key: "provincia", label: "Provincia",   locked: false },
  { key: "contrato",  label: "N° Contrato", locked: false },
  { key: "modalidad", label: "Modalidad",   locked: false },
  { key: "codigo",    label: "Código",      locked: false },
  { key: "nivel",     label: "Nivel",       locked: false },
  { key: "pts",       label: "Pts",         locked: false },
  { key: "precio",    label: "Precio",      locked: false },
  { key: "acciones",  label: "Acciones",    locked: true },
] as const;
type ColKey = (typeof COLUMNS)[number]["key"];

const DEFAULT_COLS: Record<ColKey, boolean> = {
  fecha: true, run: true, nombre: true, vendedor: true, telefono: true,
  ciudad: true, provincia: false, contrato: false,
  modalidad: true, codigo: true, nivel: true, pts: true, precio: true, acciones: true,
};

const norm = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const hasText = (text: string, query: string) => text.includes(query);

const formatSeller = (v: SaleRecord) => {
  if (!v.seller) return "Sin asignar";
  return [v.seller.nombre, v.seller.apellido].filter(Boolean).join(" ") || v.seller.username;
};

export const VentasTable: React.FC<Props> = ({
  ventas,
  vendedores,
  mesNombre,
  editandoId,
  form,
  onFormChange,
  onEdit,
  onCancel,
  onGuardar,
  onEliminar,
  guardando,
}) => {
  const [search, setSearch] = useState("");

  const { vis, colVisible, toggleCol, resetCols, showPicker, setShowPicker, pickerRef } =
    useColumnVisibility<ColKey>("cols_ventas_v1", DEFAULT_COLS);

  const filteredVentas = useMemo(() => {
    const q = norm(search.trim());
    if (!q) return ventas;
    return ventas.filter(
      (v) =>
        hasText(norm(v.full_name ?? ""), q) ||
        hasText(norm(v.run ?? ""), q) ||
        hasText(norm(v.phone ?? ""), q),
    );
  }, [ventas, search]);

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3">
        <div className="relative flex-1 max-w-xs">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar venta..."
            aria-label="Buscar venta"
            className="h-9 w-full rounded-lg border border-border bg-input pl-9 pr-3 text-sm text-foreground outline-none placeholder:text-muted-foreground focus:border-border transition"
          />
        </div>
        <ColumnPicker
          columns={COLUMNS}
          colVisible={colVisible}
          showPicker={showPicker}
          pickerRef={pickerRef}
          onToggle={toggleCol}
          onReset={resetCols}
          onTogglePicker={() => setShowPicker(!showPicker)}
        />
      </div>

      <div className="overflow-x-auto rounded-2xl border border-border bg-card scrollbar-custom">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-muted text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {vis("fecha")     && <th className="px-3 py-3">Fecha</th>}
              {vis("run")       && <th className="px-3 py-3">RUN</th>}
              {vis("nombre")    && <th className="px-3 py-3">Nombre</th>}
              {vis("vendedor")  && <th className="px-3 py-3">Vendedor</th>}
              {vis("telefono")  && <th className="px-3 py-3">Teléfono</th>}
              {vis("ciudad")    && <th className="px-3 py-3">Ciudad</th>}
              {vis("provincia") && <th className="px-3 py-3">Provincia</th>}
              {vis("contrato")  && <th className="px-3 py-3">N° Contrato</th>}
              {vis("modalidad") && <th className="px-3 py-3">Modalidad</th>}
              {vis("codigo")    && <th className="px-3 py-3">Código</th>}
              {vis("nivel")     && <th className="px-3 py-3 text-right">Nivel</th>}
              {vis("pts")       && <th className="px-3 py-3 text-right">Pts</th>}
              {vis("precio")    && <th className="px-3 py-3 text-right">Precio</th>}
              {vis("acciones")  && <th className="px-3 py-3" aria-label="Acciones" />}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {filteredVentas.length === 0 && (
              <tr>
                <td colSpan={14} className="px-4 py-8 text-center text-sm text-muted-foreground">
                  {search ? `Sin resultados para "${search}".` : `Sin ventas en ${mesNombre}.`}
                </td>
              </tr>
            )}
            {filteredVentas.map((v) => {
              const editing = editandoId === v.id;
              return (
                <tr key={v.id} className="transition hover:bg-muted/30">
                  {vis("fecha") && (
                    <td className="px-3 py-3 text-xs text-muted-foreground whitespace-nowrap">{formatFecha(v.fecha)}</td>
                  )}
                  {vis("run") && (
                    <td className="px-3 py-3">
                      {editing
                        ? <input className={INPUT_CLS} value={form.run ?? ""} onChange={(e) => onFormChange({ run: e.target.value })} aria-label="RUN" />
                        : <span className="font-mono text-xs text-muted-foreground">{v.run}</span>}
                    </td>
                  )}
                  {vis("nombre") && (
                    <td className="px-3 py-3">
                      {editing
                        ? <input className={INPUT_CLS} value={form.full_name ?? ""} onChange={(e) => onFormChange({ full_name: e.target.value })} aria-label="Nombre" />
                        : <span className="font-medium text-foreground">{v.full_name}</span>}
                    </td>
                  )}
                  {vis("vendedor") && (
                    <td className="px-3 py-3">
                      {editing ? (
                        <select
                          className={INPUT_CLS}
                          value={form.seller_user_id ?? ""}
                          onChange={(e) =>
                            onFormChange({
                              seller_user_id: e.target.value ? Number(e.target.value) : null,
                            })
                          }
                          aria-label="Vendedor"
                        >
                          <option value="">Sin asignar</option>
                          {vendedores.reduce<React.ReactNode[]>((acc, seller) => {
                            if (seller.estado !== "activo") return acc;
                            const nombre =
                              [seller.nombre, seller.apellido].filter(Boolean).join(" ") ||
                              seller.username;
                            acc.push(
                              <option key={seller.id} value={seller.id}>
                                {nombre}
                              </option>,
                            );
                            return acc;
                          }, [])}
                        </select>
                      ) : (
                        <span className="text-muted-foreground">{formatSeller(v)}</span>
                      )}
                    </td>
                  )}
                  {vis("telefono") && (
                    <td className="px-3 py-3">
                      {editing
                        ? <input className={INPUT_CLS} value={form.phone ?? ""} onChange={(e) => onFormChange({ phone: e.target.value })} aria-label="Teléfono" />
                        : <span className="text-muted-foreground">{v.phone}</span>}
                    </td>
                  )}
                  {vis("ciudad") && (
                    <td className="px-3 py-3">
                      {editing
                        ? <input className={INPUT_CLS} value={form.city ?? ""} onChange={(e) => onFormChange({ city: e.target.value })} aria-label="Ciudad" />
                        : <span className="text-muted-foreground">{v.city}</span>}
                    </td>
                  )}
                  {vis("provincia") && (
                    <td className="px-3 py-3">
                      {editing
                        ? <input className={INPUT_CLS} value={form.province ?? ""} onChange={(e) => onFormChange({ province: e.target.value })} aria-label="Provincia" />
                        : <span className="text-muted-foreground">{v.province}</span>}
                    </td>
                  )}
                  {vis("contrato") && (
                    <td className="px-3 py-3">
                      {editing
                        ? <input className={INPUT_CLS} value={form.contract_number ?? ""} onChange={(e) => onFormChange({ contract_number: e.target.value })} aria-label="N° Contrato" />
                        : <span className="font-mono text-xs text-muted-foreground">{v.contract_number}</span>}
                    </td>
                  )}
                  {vis("modalidad") && (
                    <td className="px-3 py-3">
                      <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                        {MODALIDAD_LABELS[v.modality]}
                      </span>
                    </td>
                  )}
                  {vis("codigo") && (
                    <td className="px-3 py-3"><span className="font-mono text-xs text-muted-foreground">{v.offers_code}</span></td>
                  )}
                  {vis("nivel") && (
                    <td className="px-3 py-3 text-right text-xs text-muted-foreground">{v.level_price}</td>
                  )}
                  {vis("pts") && (
                    <td className="px-3 py-3 text-right text-xs text-muted-foreground">{v.points}</td>
                  )}
                  {vis("precio") && (
                    <td className="px-3 py-3 text-right font-semibold text-foreground whitespace-nowrap">{formatPrecio(v.offers_price)}</td>
                  )}
                  {vis("acciones") && (
                    <td className="px-3 py-3">
                      {editing ? (
                        <div className="flex items-center gap-2">
                          <button type="button" onClick={onGuardar} disabled={guardando} className="text-muted-foreground hover:text-foreground transition disabled:opacity-50" aria-label="Guardar">{guardando ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}</button>
                          <button type="button" onClick={onCancel} disabled={guardando} className="text-muted-foreground hover:text-foreground transition disabled:opacity-50" aria-label="Cancelar"><X size={15} /></button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2">
                          <button type="button" onClick={() => onEdit(v)} className="text-muted-foreground hover:text-foreground transition" aria-label="Editar"><Pencil size={14} /></button>
                          <button type="button" onClick={() => onEliminar(v.id)} className="text-muted-foreground hover:text-destructive transition" aria-label="Eliminar"><Trash2 size={14} /></button>
                        </div>
                      )}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
