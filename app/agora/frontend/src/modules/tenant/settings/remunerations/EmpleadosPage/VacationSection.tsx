import { CalendarDays, Plus, Save, Trash2, X } from "lucide-react";
import type { CreateVacationLegalPeriodDto, CreateVacationRequestDto, EmployeeVacationLegalPeriod } from "../types/employeeProfile";
import { INPUT_CLS } from "./shared";
import { SectionHeader } from "./SectionHeader";
import { ErrorBanner } from "./ErrorBanner";

interface VacationSectionProps {
  vacationPeriods: EmployeeVacationLegalPeriod[];
  vacationLoading: boolean;
  vacationError: string | null;
  periodFormState: { open: boolean; form: CreateVacationLegalPeriodDto; saving: boolean };
  onTogglePeriodForm: () => void;
  onClosePeriodForm: () => void;
  onPeriodFormChange: (patch: Partial<CreateVacationLegalPeriodDto>) => void;
  onAddPeriod: () => void;
  onDeletePeriod: (id: number) => void;
  requestFormState: { openForPeriodId: number | null; form: CreateVacationRequestDto; saving: boolean };
  onToggleRequestForm: (periodId: number) => void;
  onCloseRequestForm: () => void;
  onRequestFormChange: (patch: Partial<CreateVacationRequestDto>) => void;
  onAddRequest: () => void;
  onAnnulRequest: (id: number) => void;
}

export function VacationSection({
  vacationPeriods,
  vacationLoading,
  vacationError,
  periodFormState,
  onTogglePeriodForm,
  onClosePeriodForm,
  onPeriodFormChange,
  onAddPeriod,
  onDeletePeriod,
  requestFormState,
  onToggleRequestForm,
  onCloseRequestForm,
  onRequestFormChange,
  onAddRequest,
  onAnnulRequest,
}: VacationSectionProps) {
  return (
    <div className="rounded-2xl border border-border bg-card p-5">
      <SectionHeader
        icon={<CalendarDays size={18} />}
        title="Vacaciones"
        description="Períodos legales por aniversario de contrato. Cada período controla los días disponibles y las solicitudes de disfrute."
        action={
          <button type="button" onClick={onTogglePeriodForm} className="inline-flex items-center gap-2 rounded-xl border border-border px-4 py-2 text-sm font-semibold hover:bg-input">
            <Plus size={16} /> Agregar período
          </button>
        }
      />
      {vacationError && <ErrorBanner message={vacationError} />}

      {periodFormState.open && (
        <div className="mb-5 rounded-xl border border-border bg-input/30 p-4">
          <p className="mb-3 text-sm font-semibold">Nuevo período legal</p>
          <div className="grid gap-3 md:grid-cols-3">
            <label className="space-y-1 text-sm"><span className="text-muted-foreground">Inicio período</span><input className={INPUT_CLS} type="date" value={periodFormState.form.period_start} onChange={(e) => onPeriodFormChange({ period_start: e.target.value })} /></label>
            <label className="space-y-1 text-sm"><span className="text-muted-foreground">Fin período</span><input className={INPUT_CLS} type="date" value={periodFormState.form.period_end} onChange={(e) => onPeriodFormChange({ period_end: e.target.value })} /></label>
            <label className="space-y-1 text-sm"><span className="text-muted-foreground">Días hábiles</span><input className={INPUT_CLS} type="number" min={1} value={periodFormState.form.total_days} onChange={(e) => onPeriodFormChange({ total_days: Number(e.target.value) })} /></label>
            <label className="col-span-3 space-y-1 text-sm"><span className="text-muted-foreground">Notas</span><input className={INPUT_CLS} value={periodFormState.form.notes ?? ""} onChange={(e) => onPeriodFormChange({ notes: e.target.value || null })} /></label>
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <button type="button" onClick={onClosePeriodForm} className="rounded-xl border border-border px-4 py-2 text-sm">Cancelar</button>
            <button type="button" onClick={onAddPeriod} disabled={periodFormState.saving || !periodFormState.form.period_start || !periodFormState.form.period_end} className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50">
              <Save size={16} /> {periodFormState.saving ? "Guardando..." : "Guardar período"}
            </button>
          </div>
        </div>
      )}

      {vacationLoading ? (
        <p className="py-6 text-center text-sm text-muted-foreground">Cargando...</p>
      ) : vacationPeriods.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">Sin períodos legales de vacaciones registrados.</p>
      ) : (
        <div className="space-y-4">
          {vacationPeriods.map((period) => (
            <div key={period.id} className="rounded-xl border border-border bg-background p-4">
              <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="font-semibold">{period.period_start.slice(0, 10)} → {period.period_end.slice(0, 10)}</span>
                  <span className="rounded-full bg-input px-2 py-0.5 text-xs text-muted-foreground">{period.total_days} días totales</span>
                  <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary">{period.days_used} usados</span>
                  <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-foreground">{period.days_available} disponibles</span>
                </div>
                <div className="flex gap-2">
                  <button type="button" onClick={() => onToggleRequestForm(period.id)} className="inline-flex items-center gap-1 rounded-lg border border-border px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground">
                    <Plus size={14} /> Registrar disfrute
                  </button>
                  <button aria-label="Eliminar periodo de vacaciones" type="button" onClick={() => onDeletePeriod(period.id)} className="inline-flex items-center gap-1 rounded-lg border border-border px-3 py-1.5 text-xs text-muted-foreground hover:text-destructive">
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>

              {requestFormState.openForPeriodId === period.id && (
                <div className="mt-3 rounded-lg border border-border bg-card p-3">
                  <p className="mb-2 text-xs font-semibold text-muted-foreground">Nuevo disfrute — el sistema calculará los días hábiles del rango</p>
                  <div className="flex flex-wrap gap-3">
                    <label className="space-y-1 text-sm"><span className="text-muted-foreground">Inicio</span><input className={INPUT_CLS} type="date" value={requestFormState.form.start_date} onChange={(e) => onRequestFormChange({ start_date: e.target.value })} /></label>
                    <label className="space-y-1 text-sm"><span className="text-muted-foreground">Fin</span><input className={INPUT_CLS} type="date" value={requestFormState.form.end_date} onChange={(e) => onRequestFormChange({ end_date: e.target.value })} /></label>
                    <label className="space-y-1 text-sm"><span className="text-muted-foreground">Notas</span><input className={INPUT_CLS} value={requestFormState.form.notes ?? ""} onChange={(e) => onRequestFormChange({ notes: e.target.value || null })} placeholder="Opcional" /></label>
                  </div>
                  <div className="mt-3 flex gap-2 justify-end">
                    <button type="button" onClick={onCloseRequestForm} className="rounded-lg border border-border px-3 py-1.5 text-xs"><X size={12} /> Cancelar</button>
                    <button type="button" onClick={onAddRequest} disabled={requestFormState.saving || !requestFormState.form.start_date || !requestFormState.form.end_date} className="inline-flex items-center gap-2 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground disabled:opacity-50">
                      <Save size={12} /> {requestFormState.saving ? "Guardando..." : "Registrar"}
                    </button>
                  </div>
                </div>
              )}

              {period.requests.length > 0 && (
                <div className="mt-3 overflow-x-auto">
                  <table className="min-w-[580px] w-full text-xs">
                    <thead className="text-left uppercase tracking-[0.15em] text-muted-foreground">
                      <tr className="border-b border-border">
                        <th className="py-2 pr-4">Inicio</th>
                        <th className="py-2 pr-4">Fin</th>
                        <th className="py-2 pr-4">Días hábiles</th>
                        <th className="py-2 pr-4">Estado</th>
                        <th className="py-2 pr-4">Notas</th>
                        <th className="py-2 text-right">Acciones</th>
                      </tr>
                    </thead>
                    <tbody>
                      {period.requests.map((req) => (
                        <tr key={req.id} className="border-b border-border/50">
                          <td className="py-2 pr-4">{req.start_date.slice(0, 10)}</td>
                          <td className="py-2 pr-4">{req.end_date.slice(0, 10)}</td>
                          <td className="py-2 pr-4 font-semibold">{req.working_days_count}</td>
                          <td className="py-2 pr-4">
                            <span className={req.status === "ACTIVE" ? "text-foreground" : "text-muted-foreground line-through"}>
                              {req.status === "ACTIVE" ? "Activo" : "Anulado"}
                            </span>
                          </td>
                          <td className="py-2 pr-4 text-muted-foreground">{req.notes ?? "—"}</td>
                          <td className="py-2 text-right">
                            {req.status === "ACTIVE" && (
                              <button type="button" onClick={() => onAnnulRequest(req.id)} className="rounded border border-border px-2 py-1 text-muted-foreground hover:text-destructive">
                                Anular
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
