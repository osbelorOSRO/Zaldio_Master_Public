import { Plus, Save, ShieldCheck, Trash2 } from "lucide-react";
import type { CreatePrevisionesHistoryEntryDto, EmployeePrevisionesHistory } from "../types/employeeProfile";
import { INPUT_CLS } from "./shared";
import { SectionHeader } from "./SectionHeader";
import { ErrorBanner } from "./ErrorBanner";

interface PrevisionesSectionProps {
  previsionesHistory: EmployeePrevisionesHistory[];
  previsionesLoading: boolean;
  previsionesError: string | null;
  formState: { open: boolean; form: CreatePrevisionesHistoryEntryDto; saving: boolean };
  onToggleForm: () => void;
  onCloseForm: () => void;
  onFormChange: (patch: Partial<CreatePrevisionesHistoryEntryDto>) => void;
  onAdd: () => void;
  onDelete: (id: number) => void;
}

export function PrevisionesSection({
  previsionesHistory,
  previsionesLoading,
  previsionesError,
  formState,
  onToggleForm,
  onCloseForm,
  onFormChange,
  onAdd,
  onDelete,
}: PrevisionesSectionProps) {
  return (
    <div className="rounded-2xl border border-border bg-card p-5">
      <SectionHeader
        icon={<ShieldCheck size={18} />}
        title="Previsiones"
        description="Historial de AFP, salud, caja compensación y demás instituciones. Vigentes desde la fecha de registro."
        action={
          <button type="button" onClick={onToggleForm} className="inline-flex items-center gap-2 rounded-xl border border-border px-4 py-2 text-sm font-semibold hover:bg-input">
            <Plus size={16} /> Agregar entrada
          </button>
        }
      />
      {previsionesError && <ErrorBanner message={previsionesError} />}

      {formState.open && (
        <div className="mb-5 rounded-xl border border-border bg-input/30 p-4">
          <p className="mb-3 text-sm font-semibold">Nueva entrada de previsiones</p>
          <div className="grid gap-3 md:grid-cols-3">
            <label className="space-y-1 text-sm"><span className="text-muted-foreground">Vigente desde</span><input className={INPUT_CLS} type="date" value={formState.form.effective_from} onChange={(e) => onFormChange({ effective_from: e.target.value })} /></label>
            <label className="space-y-1 text-sm"><span className="text-muted-foreground">Salud</span><input className={INPUT_CLS} value={formState.form.health_provider ?? ""} onChange={(e) => onFormChange({ health_provider: e.target.value || null })} placeholder="Ej. Fonasa A" /></label>
            <label className="space-y-1 text-sm"><span className="text-muted-foreground">AFP</span><input className={INPUT_CLS} value={formState.form.pension_provider ?? ""} onChange={(e) => onFormChange({ pension_provider: e.target.value || null })} /></label>
            <label className="space-y-1 text-sm"><span className="text-muted-foreground">Caja compensación</span><input className={INPUT_CLS} value={formState.form.compensation_fund ?? ""} onChange={(e) => onFormChange({ compensation_fund: e.target.value || null })} /></label>
            <label className="space-y-1 text-sm"><span className="text-muted-foreground">Cesantía</span><input className={INPUT_CLS} value={formState.form.unemployment_insurance ?? ""} onChange={(e) => onFormChange({ unemployment_insurance: e.target.value || null })} /></label>
            <label className="space-y-1 text-sm"><span className="text-muted-foreground">Mutual / ASCH</span><input className={INPUT_CLS} value={formState.form.mutual_provider ?? ""} onChange={(e) => onFormChange({ mutual_provider: e.target.value || null })} /></label>
            <label className="col-span-3 space-y-1 text-sm"><span className="text-muted-foreground">Notas</span><input className={INPUT_CLS} value={formState.form.notes ?? ""} onChange={(e) => onFormChange({ notes: e.target.value || null })} placeholder="Ej. Cambio de AFP" /></label>
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <button type="button" onClick={onCloseForm} className="rounded-xl border border-border px-4 py-2 text-sm">Cancelar</button>
            <button type="button" onClick={onAdd} disabled={formState.saving || !formState.form.effective_from} className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50">
              <Save size={16} /> {formState.saving ? "Guardando..." : "Guardar"}
            </button>
          </div>
        </div>
      )}

      {previsionesLoading ? (
        <p className="py-6 text-center text-sm text-muted-foreground">Cargando...</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="min-w-[800px] w-full text-sm">
            <thead className="text-left text-xs uppercase tracking-[0.18em] text-muted-foreground">
              <tr className="border-b border-border">
                <th className="py-3 pr-4">Vigente desde</th>
                <th className="py-3 pr-4">Salud</th>
                <th className="py-3 pr-4">AFP</th>
                <th className="py-3 pr-4">Caja</th>
                <th className="py-3 pr-4">Cesantía</th>
                <th className="py-3 pr-4">Mutual</th>
                <th className="py-3 pr-4 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {previsionesHistory.map((entry) => (
                <tr key={entry.id} className="border-b border-border/70">
                  <td className="py-3 pr-4 font-medium">{entry.effective_from.slice(0, 10)}</td>
                  <td className="py-3 pr-4 text-muted-foreground">{entry.health_provider ?? "—"}</td>
                  <td className="py-3 pr-4 text-muted-foreground">{entry.pension_provider ?? "—"}</td>
                  <td className="py-3 pr-4 text-muted-foreground">{entry.compensation_fund ?? "—"}</td>
                  <td className="py-3 pr-4 text-muted-foreground">{entry.unemployment_insurance ?? "—"}</td>
                  <td className="py-3 pr-4 text-muted-foreground">{entry.mutual_provider ?? "—"}</td>
                  <td className="py-3 pr-4 text-right">
                    <button type="button" onClick={() => onDelete(entry.id)} className="inline-flex items-center gap-1 rounded-lg border border-border px-3 py-1.5 text-xs text-muted-foreground hover:text-destructive">
                      <Trash2 size={14} /> Eliminar
                    </button>
                  </td>
                </tr>
              ))}
              {previsionesHistory.length === 0 && (
                <tr><td colSpan={7} className="py-8 text-center text-muted-foreground">Sin historial de previsiones.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
