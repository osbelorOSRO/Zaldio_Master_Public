import { Save, X } from "lucide-react";
import type { UpsertCommissionPointTierDto } from "../types/commissionPointTier";
import { INPUT_CLS, SELECT_CLS } from "./shared";

export type TierFormState = UpsertCommissionPointTierDto & { label: string; min_points: number; bonus_amount: number; active: boolean };

type TierEditRowProps = {
  form: TierFormState;
  saving: boolean;
  onChange: <K extends keyof UpsertCommissionPointTierDto>(k: K, v: UpsertCommissionPointTierDto[K]) => void;
  onSave: () => void;
  onCancel: () => void;
};

export function TierEditRow({ form, saving, onChange, onSave, onCancel }: TierEditRowProps) {
  const openEnded = form.max_points === null || form.max_points === undefined;
  return (
    <tr className="border-b border-border bg-input/40">
      <td className="py-3 pr-4"><input className={INPUT_CLS} value={form.label} onChange={(e) => onChange("label", e.target.value)} placeholder="Ej. Tramo 1" aria-label="Nombre del tramo" /></td>
      <td className="py-3 pr-4"><input className={INPUT_CLS} type="number" step="0.25" min={0} value={form.min_points} onChange={(e) => onChange("min_points", Number(e.target.value))} aria-label="Mínimo de puntos" /></td>
      <td className="py-3 pr-4">
        <div className="flex items-center gap-2">
          <input className={INPUT_CLS} type="number" step="0.25" min={0} disabled={openEnded} value={openEnded ? "" : (form.max_points ?? "")} onChange={(e) => onChange("max_points", e.target.value ? Number(e.target.value) : null)} aria-label="Máximo de puntos" />
          <label className="flex cursor-pointer items-center gap-1 whitespace-nowrap text-xs text-muted-foreground">
            <input type="checkbox" className="accent-primary" checked={openEnded} onChange={(e) => onChange("max_points", e.target.checked ? null : (form.min_points ?? 0) + 4.75)} /> Sin límite
          </label>
        </div>
      </td>
      <td className="py-3 pr-4"><input className={INPUT_CLS} type="number" min={0} value={form.bonus_amount} onChange={(e) => onChange("bonus_amount", Number(e.target.value))} aria-label="Monto del bono" /></td>
      <td className="py-3 pr-4">
        <select aria-label="Estado del bono" className={SELECT_CLS} value={form.active ? "true" : "false"} onChange={(e) => onChange("active", e.target.value === "true")}>
          <option value="true">Activo</option><option value="false">Inactivo</option>
        </select>
      </td>
      <td className="py-3 pr-4 text-right">
        <div className="inline-flex gap-2">
          <button type="button" onClick={onSave} disabled={saving} className="rounded-lg border border-border px-3 py-1.5 text-xs text-foreground disabled:opacity-50" aria-label="Guardar"><Save size={14} /></button>
          <button type="button" onClick={onCancel} className="rounded-lg border border-border px-3 py-1.5 text-xs text-muted-foreground" aria-label="Cancelar"><X size={14} /></button>
        </div>
      </td>
    </tr>
  );
}
