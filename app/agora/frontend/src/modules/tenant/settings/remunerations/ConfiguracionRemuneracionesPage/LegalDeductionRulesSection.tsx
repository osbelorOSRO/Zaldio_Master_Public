import { CirclePlus } from "lucide-react";
import type { LegalDeductionRule, UpsertLegalDeductionRuleDto } from "../types/commissionPackage";
import { RuleEditRow } from "./RuleEditRow";
import { deductionTypeLabels, money } from "./shared";

type LegalDeductionRulesSectionProps = {
  rules: LegalDeductionRule[];
  editingRuleId: number | null;
  ruleForm: UpsertLegalDeductionRuleDto;
  ruleSaving: boolean;
  onAdd: () => void;
  onEdit: (rule: LegalDeductionRule) => void;
  onChange: <K extends keyof UpsertLegalDeductionRuleDto>(k: K, v: UpsertLegalDeductionRuleDto[K]) => void;
  onSave: () => void;
  onCancel: () => void;
  onDelete: (rule: LegalDeductionRule) => void;
};

export function LegalDeductionRulesSection({
  rules,
  editingRuleId,
  ruleForm,
  ruleSaving,
  onAdd,
  onEdit,
  onChange,
  onSave,
  onCancel,
  onDelete,
}: LegalDeductionRulesSectionProps) {
  return (
    <div className="rounded-2xl border border-border bg-card p-5">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-lg font-semibold">Reglas de descuentos legales</h2>
          <p className="text-sm text-muted-foreground">Parametriza AFP, salud y cesantía por institución. El backend calcula AFP 10% + comisión, salud 7% mínimo y cesantía 0,6% solo en indefinidos.</p>
        </div>
        <button type="button" onClick={onAdd} disabled={editingRuleId !== null} className="inline-flex items-center gap-2 rounded-xl border border-border px-4 py-2 text-sm font-semibold hover:bg-input disabled:opacity-50">
          <CirclePlus size={16} /> Agregar regla
        </button>
      </div>
      <div className="mt-5 overflow-x-auto">
        <table className="min-w-[980px] w-full text-sm">
          <thead className="text-left text-xs uppercase tracking-[0.18em] text-muted-foreground">
            <tr className="border-b border-border">
              <th className="py-3 pr-4">Tipo</th>
              <th className="py-3 pr-4">Institución</th>
              <th className="py-3 pr-4">Etiqueta</th>
              <th className="py-3 pr-4">%</th>
              <th className="py-3 pr-4">Monto fijo</th>
              <th className="py-3 pr-4">Desde</th>
              <th className="py-3 pr-4">Hasta</th>
              <th className="py-3 pr-4">Estado</th>
              <th className="py-3 pr-4 text-right">Acciones</th>
            </tr>
          </thead>
          <tbody>
            {editingRuleId === 0 && <RuleEditRow form={ruleForm} saving={ruleSaving} onChange={onChange} onSave={onSave} onCancel={onCancel} />}
            {rules.map((rule) =>
              editingRuleId === rule.id ? (
                <RuleEditRow key={rule.id} form={ruleForm} saving={ruleSaving} onChange={onChange} onSave={onSave} onCancel={onCancel} />
              ) : (
                <tr key={rule.id} className="border-b border-border/70">
                  <td className="py-3 pr-4">{deductionTypeLabels[rule.type]}</td>
                  <td className="py-3 pr-4 font-semibold">{rule.provider_name}</td>
                  <td className="py-3 pr-4">{rule.label}</td>
                  <td className="py-3 pr-4">{rule.percentage.toFixed(4)}%</td>
                  <td className="py-3 pr-4">{money(rule.fixed_amount)}</td>
                  <td className="py-3 pr-4">{rule.effective_from}</td>
                  <td className="py-3 pr-4">{rule.effective_to ?? "—"}</td>
                  <td className="py-3 pr-4">{rule.active ? "Activo" : "Inactivo"}</td>
                  <td className="py-3 pr-4 text-right">
                    <div className="inline-flex gap-2">
                      <button type="button" onClick={() => onEdit(rule)} className="rounded-lg border border-border px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground">Editar</button>
                      <button type="button" onClick={() => onDelete(rule)} className="rounded-lg border border-border px-3 py-1.5 text-xs text-muted-foreground hover:text-destructive">Eliminar</button>
                    </div>
                  </td>
                </tr>
              )
            )}
            {rules.length === 0 && editingRuleId !== 0 && (
              <tr><td colSpan={9} className="py-10 text-center text-muted-foreground">No hay reglas configuradas.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
