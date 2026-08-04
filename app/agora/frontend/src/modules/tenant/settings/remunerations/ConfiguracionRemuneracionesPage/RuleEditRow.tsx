import { Save, X } from "lucide-react";
import type { LegalDeductionType, UpsertLegalDeductionRuleDto } from "../types/commissionPackage";
import { INPUT_CLS, SELECT_CLS, deductionTypeLabels } from "./shared";

type RuleEditRowProps = {
  form: UpsertLegalDeductionRuleDto;
  saving: boolean;
  onChange: <K extends keyof UpsertLegalDeductionRuleDto>(k: K, v: UpsertLegalDeductionRuleDto[K]) => void;
  onSave: () => void;
  onCancel: () => void;
};

export function RuleEditRow({ form, saving, onChange, onSave, onCancel }: RuleEditRowProps) {
  return (
    <tr className="border-b border-border bg-input/40">
      <td className="py-3 pr-4">
        <select aria-label="Tipo de descuento legal" className={SELECT_CLS} value={form.type} onChange={(e) => onChange("type", e.target.value as LegalDeductionType)}>
          {Object.entries(deductionTypeLabels).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </td>
      <td className="py-3 pr-4"><input className={INPUT_CLS} value={form.provider_name} onChange={(e) => onChange("provider_name", e.target.value)} placeholder="Ej. AFP Uno" aria-label="Institución" /></td>
      <td className="py-3 pr-4"><input className={INPUT_CLS} value={form.label} onChange={(e) => onChange("label", e.target.value)} placeholder="Ej. Comisión AFP" aria-label="Etiqueta" /></td>
      <td className="py-3 pr-4"><input className={INPUT_CLS} type="number" step="0.0001" min={0} max={100} value={form.percentage} onChange={(e) => onChange("percentage", Number(e.target.value))} aria-label="Porcentaje" /></td>
      <td className="py-3 pr-4"><input className={INPUT_CLS} type="number" min={0} value={form.fixed_amount ?? 0} onChange={(e) => onChange("fixed_amount", Number(e.target.value))} aria-label="Monto fijo" /></td>
      <td className="py-3 pr-4"><input className={INPUT_CLS} type="date" value={form.effective_from} onChange={(e) => onChange("effective_from", e.target.value)} aria-label="Vigente desde" /></td>
      <td className="py-3 pr-4"><input className={INPUT_CLS} type="date" value={form.effective_to ?? ""} onChange={(e) => onChange("effective_to", e.target.value || null)} aria-label="Vigente hasta" /></td>
      <td className="py-3 pr-4">
        <select aria-label="Estado del descuento legal" className={SELECT_CLS} value={form.active === false ? "false" : "true"} onChange={(e) => onChange("active", e.target.value === "true")}>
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
