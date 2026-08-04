import { History, Plus, Save, Trash2 } from "lucide-react";
import type { CreateSalaryHistoryEntryDto, EmployeeSalaryHistory } from "../types/employeeProfile";
import { formatCLP, INPUT_CLS } from "./shared";
import { SectionHeader } from "./SectionHeader";
import { ErrorBanner } from "./ErrorBanner";

interface SalaryHistorySectionProps {
  salaryHistory: EmployeeSalaryHistory[];
  salaryLoading: boolean;
  salaryError: string | null;
  formState: { open: boolean; form: CreateSalaryHistoryEntryDto; saving: boolean };
  onToggleForm: () => void;
  onCloseForm: () => void;
  onFormChange: (patch: Partial<CreateSalaryHistoryEntryDto>) => void;
  onAdd: () => void;
  onDelete: (id: number) => void;
}

export function SalaryHistorySection({
  salaryHistory,
  salaryLoading,
  salaryError,
  formState,
  onToggleForm,
  onCloseForm,
  onFormChange,
  onAdd,
  onDelete,
}: SalaryHistorySectionProps) {
  return (
    <div className="rounded-2xl border border-border bg-card p-5">
      <SectionHeader
        icon={<History size={18} />}
        title="Remuneración"
        description="Historial de sueldo base y gratificación. El cálculo usa la entrada vigente al inicio del período."
        action={
          <button type="button" onClick={onToggleForm} className="inline-flex items-center gap-2 rounded-xl border border-border px-4 py-2 text-sm font-semibold hover:bg-input">
            <Plus size={16} /> Agregar entrada
          </button>
        }
      />
      {salaryError && <ErrorBanner message={salaryError} />}

      {formState.open && (
        <div className="mb-5 rounded-xl border border-border bg-input/30 p-4">
          <p className="mb-3 text-sm font-semibold">Nueva entrada de remuneración</p>
          <div className="grid gap-3 md:grid-cols-3">
            <label className="space-y-1 text-sm"><span className="text-muted-foreground">Vigente desde</span><input className={INPUT_CLS} type="date" value={formState.form.effective_from} onChange={(e) => onFormChange({ effective_from: e.target.value })} /></label>
            <label className="space-y-1 text-sm"><span className="text-muted-foreground">Sueldo base</span><input className={INPUT_CLS} type="number" min={0} value={formState.form.base_salary} onChange={(e) => onFormChange({ base_salary: Number(e.target.value) })} /></label>
            <label className="space-y-1 text-sm"><span className="text-muted-foreground">Gratificación fija</span><input className={INPUT_CLS} type="number" min={0} value={formState.form.fixed_gratification} onChange={(e) => onFormChange({ fixed_gratification: Number(e.target.value) })} /></label>
            <label className="col-span-3 space-y-1 text-sm"><span className="text-muted-foreground">Notas</span><input className={INPUT_CLS} value={formState.form.notes ?? ""} onChange={(e) => onFormChange({ notes: e.target.value || null })} placeholder="Ej. Reajuste anual IPC" /></label>
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <button type="button" onClick={onCloseForm} className="rounded-xl border border-border px-4 py-2 text-sm">Cancelar</button>
            <button type="button" onClick={onAdd} disabled={formState.saving || !formState.form.effective_from} className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50">
              <Save size={16} /> {formState.saving ? "Guardando..." : "Guardar"}
            </button>
          </div>
        </div>
      )}

      {salaryLoading ? (
        <p className="py-6 text-center text-sm text-muted-foreground">Cargando...</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="min-w-[600px] w-full text-sm">
            <thead className="text-left text-xs uppercase tracking-[0.18em] text-muted-foreground">
              <tr className="border-b border-border">
                <th className="py-3 pr-4">Vigente desde</th>
                <th className="py-3 pr-4">Sueldo base</th>
                <th className="py-3 pr-4">Gratificación</th>
                <th className="py-3 pr-4">Notas</th>
                <th className="py-3 pr-4 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {salaryHistory.map((entry) => (
                <tr key={entry.id} className="border-b border-border/70">
                  <td className="py-3 pr-4 font-medium">{entry.effective_from.slice(0, 10)}</td>
                  <td className="py-3 pr-4">{formatCLP(entry.base_salary)}</td>
                  <td className="py-3 pr-4">{formatCLP(entry.fixed_gratification)}</td>
                  <td className="py-3 pr-4 text-muted-foreground">{entry.notes ?? "—"}</td>
                  <td className="py-3 pr-4 text-right">
                    <button type="button" onClick={() => onDelete(entry.id)} className="inline-flex items-center gap-1 rounded-lg border border-border px-3 py-1.5 text-xs text-muted-foreground hover:text-destructive">
                      <Trash2 size={14} /> Eliminar
                    </button>
                  </td>
                </tr>
              ))}
              {salaryHistory.length === 0 && (
                <tr><td colSpan={5} className="py-8 text-center text-muted-foreground">Sin historial. Agrega la primera entrada.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
