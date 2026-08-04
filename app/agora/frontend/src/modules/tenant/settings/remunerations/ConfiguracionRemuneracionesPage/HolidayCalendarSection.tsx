import { CalendarDays, FileUp } from "lucide-react";
import type { HolidayCalendarEntry, HolidayType, MonthlyCalendarSummary } from "../types/holidayCalendar";
import { INPUT_CLS } from "./shared";

const holidayTypeLabels: Record<HolidayType, string> = {
  PUBLIC: "Público",
  RELIGIOUS: "Religioso",
  COMPANY: "Empresa",
  OTHER: "Otro",
};

type HolidayCalendarSectionProps = {
  year: number;
  month: number;
  source: string;
  fileName: string | null;
  csv: string;
  loading: boolean;
  summary: MonthlyCalendarSummary | null;
  holidays: HolidayCalendarEntry[];
  onYearChange: (year: number) => void;
  onMonthChange: (month: number) => void;
  onSourceChange: (source: string) => void;
  onFileSelected: (file: File) => void;
  onLoad: () => void;
  onImport: () => void;
};

export function HolidayCalendarSection({
  year,
  month,
  source,
  fileName,
  csv,
  loading,
  summary,
  holidays,
  onYearChange,
  onMonthChange,
  onSourceChange,
  onFileSelected,
  onLoad,
  onImport,
}: HolidayCalendarSectionProps) {
  return (
    <div className="rounded-2xl border border-border bg-card p-5">
      <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div>
          <h2 className="text-lg font-semibold">Calendario de feriados</h2>
          <p className="text-sm text-muted-foreground">Fuente propia recargable por año para semana corrida, vacaciones y liquidaciones futuras.</p>
        </div>
        <div className="grid gap-2 md:grid-cols-[110px_110px_180px_auto]">
          <label className="space-y-1 text-sm"><span className="text-muted-foreground">Año</span><input className={INPUT_CLS} type="number" min={2020} max={2100} value={year} onChange={(e) => onYearChange(Number(e.target.value))} /></label>
          <label className="space-y-1 text-sm"><span className="text-muted-foreground">Mes</span><input className={INPUT_CLS} type="number" min={1} max={12} value={month} onChange={(e) => onMonthChange(Number(e.target.value))} /></label>
          <label className="space-y-1 text-sm"><span className="text-muted-foreground">Fuente</span><input className={INPUT_CLS} value={source} onChange={(e) => onSourceChange(e.target.value)} placeholder="Ej. carga RRHH" /></label>
          <button type="button" onClick={onLoad} disabled={loading} className="inline-flex items-center justify-center gap-2 rounded-xl border border-border px-4 py-2 text-sm font-semibold hover:bg-input disabled:opacity-50">
            <CalendarDays size={16} /> Ver año
          </button>
        </div>
      </div>

      {summary && (
        <div className="mt-5 grid gap-3 md:grid-cols-5">
          {[
            { label: "Laborales", value: summary.labor_days_count, desc: "Lunes a viernes sin feriados pagados." },
            { label: "Domingos", value: summary.sundays_count, desc: "Pagables para semana corrida." },
            { label: "Feriados hábiles", value: summary.paid_weekday_holidays_count, desc: "Activos/pagados de lunes a viernes." },
            { label: "Sábados excluidos", value: summary.saturdays_excluded_count, desc: "No laborales y no pagables." },
            { label: "Base pagable", value: summary.payable_non_working_days_count, desc: "Domingos + feriados hábiles sin duplicar." },
          ].map(({ label, value, desc }) => (
            <div key={label} className="rounded-xl border border-border bg-background p-4">
              <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">{label}</p>
              <p className="mt-2 text-2xl font-bold">{value}</p>
              <p className="mt-1 text-xs text-muted-foreground">{desc}</p>
            </div>
          ))}
        </div>
      )}

      <div className="mt-5 grid gap-4 lg:grid-cols-[420px_1fr]">
        <div className="rounded-xl border border-border bg-background p-4">
          <h3 className="font-semibold">Importar CSV anual</h3>
          <p className="mt-1 text-sm text-muted-foreground">La importación reemplaza todos los feriados existentes del año seleccionado.</p>
          <pre className="mt-3 overflow-x-auto rounded-lg border border-border bg-card p-3 text-xs text-muted-foreground">{`fecha,nombre,tipo,pagado,activo,fuente\n2026-01-01,Año Nuevo,PUBLIC,true,true,feriados-2026\n2026-04-03,Viernes Santo,RELIGIOUS,true,true,feriados-2026`}</pre>
          <p className="mt-2 text-xs text-muted-foreground">Tipos: PUBLIC, RELIGIOUS, COMPANY, OTHER. También se acepta separador punto y coma.</p>
          <div className="mt-4 flex flex-col gap-3">
            <label className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-border px-4 py-2 text-sm font-semibold hover:bg-input">
              <FileUp size={16} /> Seleccionar CSV
              <input type="file" accept=".csv,text/csv" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) onFileSelected(f); }} />
            </label>
            {fileName && <p className="text-xs text-muted-foreground">Archivo: {fileName}</p>}
            <button type="button" onClick={onImport} disabled={loading || !csv.trim()} className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:cursor-not-allowed disabled:opacity-50">
              {loading ? "Importando..." : "Importar y reemplazar año"}
            </button>
          </div>
        </div>

        <div className="min-w-0 overflow-x-auto rounded-xl border border-border bg-background">
          <table className="min-w-[700px] w-full text-sm">
            <thead className="text-left text-xs uppercase tracking-[0.18em] text-muted-foreground">
              <tr className="border-b border-border">
                <th className="px-4 py-3">Fecha</th>
                <th className="px-4 py-3">Nombre</th>
                <th className="px-4 py-3">Tipo</th>
                <th className="px-4 py-3">Pagado</th>
                <th className="px-4 py-3">Activo</th>
                <th className="px-4 py-3">Fuente</th>
              </tr>
            </thead>
            <tbody>
              {holidays.map((h) => (
                <tr key={h.id} className="border-b border-border/70">
                  <td className="px-4 py-3 font-semibold">{h.date}</td>
                  <td className="px-4 py-3">{h.name}</td>
                  <td className="px-4 py-3">{holidayTypeLabels[h.type]}</td>
                  <td className="px-4 py-3">{h.paid ? "Sí" : "No"}</td>
                  <td className="px-4 py-3">{h.active ? "Sí" : "No"}</td>
                  <td className="px-4 py-3">{h.source_label ?? "—"}</td>
                </tr>
              ))}
              {holidays.length === 0 && (
                <tr><td colSpan={6} className="py-10 text-center text-muted-foreground">No hay feriados cargados para el año seleccionado.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
