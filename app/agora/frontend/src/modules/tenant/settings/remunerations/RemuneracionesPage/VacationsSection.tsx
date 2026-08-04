import { CalendarDays } from "lucide-react";
import type { VacationPeriod } from "../types/commissionPackage";
import type { EmployeeProfile } from "../types/employeeProfile";
import { SectionCard } from "./SectionCard";
import { displayUser, formatPeriod, INPUT_CLS, SELECT_CLS } from "./shared";

export type VacationFormState = { user_id: string; start_date: string; end_date: string; notes: string };

type VacationsSectionProps = {
  year: number;
  month: number;
  profiles: EmployeeProfile[];
  vacations: VacationPeriod[];
  vacationForm: VacationFormState;
  onVacationFormChange: (updater: (form: VacationFormState) => VacationFormState) => void;
  vacationSaving: boolean;
  onCreate: () => void;
  onAnnul: (id: number) => void;
};

export function VacationsSection({
  year,
  month,
  profiles,
  vacations,
  vacationForm,
  onVacationFormChange,
  vacationSaving,
  onCreate,
  onAnnul,
}: VacationsSectionProps) {
  return (
    <SectionCard
      title="Vacaciones del período"
      description={`Vacaciones que caen en ${formatPeriod(year, month)}. Se usan para calcular el bono vacaciones. Sábados, domingos y feriados pagados no cuentan como hábiles.`}
    >
      <div className="grid gap-3 md:grid-cols-[1.4fr_1fr_1fr_1.2fr_auto]">
        <label className="space-y-1 text-sm">
          <span className="text-muted-foreground">Colaborador</span>
          <select className={SELECT_CLS} value={vacationForm.user_id} onChange={(e) => onVacationFormChange((p) => ({ ...p, user_id: e.target.value }))}>
            <option value="">Selecciona</option>
            {profiles.map((p) => <option key={p.user_id} value={p.user_id}>{displayUser(p.user)}</option>)}
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span className="text-muted-foreground">Inicio</span>
          <input className={INPUT_CLS} type="date" value={vacationForm.start_date} onChange={(e) => onVacationFormChange((p) => ({ ...p, start_date: e.target.value }))} />
        </label>
        <label className="space-y-1 text-sm">
          <span className="text-muted-foreground">Fin</span>
          <input className={INPUT_CLS} type="date" value={vacationForm.end_date} onChange={(e) => onVacationFormChange((p) => ({ ...p, end_date: e.target.value }))} />
        </label>
        <label className="space-y-1 text-sm">
          <span className="text-muted-foreground">Nota</span>
          <input className={INPUT_CLS} value={vacationForm.notes} onChange={(e) => onVacationFormChange((p) => ({ ...p, notes: e.target.value }))} placeholder="Opcional" />
        </label>
        <button type="button" onClick={onCreate} disabled={vacationSaving || !vacationForm.user_id || !vacationForm.start_date || !vacationForm.end_date} className="inline-flex items-center justify-center gap-2 rounded-xl border border-border px-4 py-2 text-sm font-semibold hover:bg-input disabled:opacity-50">
          <CalendarDays size={16} /> Guardar
        </button>
      </div>

      <div className="mt-4 overflow-x-auto">
        <table className="min-w-[700px] w-full text-sm">
          <thead className="text-left text-xs uppercase tracking-[0.18em] text-muted-foreground">
            <tr className="border-b border-border">
              <th className="py-3 pr-4">Colaborador</th>
              <th className="py-3 pr-4">Inicio</th>
              <th className="py-3 pr-4">Fin</th>
              <th className="py-3 pr-4">Estado</th>
              <th className="py-3 pr-4">Nota</th>
              <th className="py-3 pr-4 text-right">Acciones</th>
            </tr>
          </thead>
          <tbody>
            {vacations.map((v) => {
              const profile = profiles.find((p) => p.user_id === v.user_id);
              return (
                <tr key={v.id} className="border-b border-border/70">
                  <td className="py-3 pr-4 font-semibold">{profile ? displayUser(profile.user) : v.user_id}</td>
                  <td className="py-3 pr-4">{v.start_date}</td>
                  <td className="py-3 pr-4">{v.end_date}</td>
                  <td className="py-3 pr-4">{v.status === "ACTIVE" ? "Activo" : "Anulado"}</td>
                  <td className="py-3 pr-4 text-muted-foreground">{v.notes ?? "—"}</td>
                  <td className="py-3 pr-4 text-right">
                    <button type="button" onClick={() => onAnnul(v.id)} disabled={vacationSaving || v.status === "ANNULLED"} className="rounded-lg border border-border px-3 py-1.5 text-xs text-muted-foreground hover:text-destructive disabled:opacity-40">Anular</button>
                  </td>
                </tr>
              );
            })}
            {vacations.length === 0 && (
              <tr><td colSpan={6} className="py-8 text-center text-muted-foreground">No hay vacaciones registradas para el mes de pago.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </SectionCard>
  );
}
