import type { PayrollRun } from "../types/commissionPackage";
import { SectionCard } from "./SectionCard";
import { formatPeriod, money, payrollStatusLabels } from "./shared";

type PayrollHistorySectionProps = {
  payrollRuns: PayrollRun[];
  onSelectRun: (id: number) => void;
};

export function PayrollHistorySection({ payrollRuns, onSelectRun }: PayrollHistorySectionProps) {
  return (
    <SectionCard
      title="Historial de liquidaciones"
      description="Totales por período. Los montos son la suma de todos los colaboradores incluidos en cada liquidación."
    >
      <div className="overflow-x-auto">
        <table className="min-w-[960px] w-full text-sm">
          <thead className="text-left text-xs uppercase tracking-[0.18em] text-muted-foreground">
            <tr className="border-b border-border">
              <th className="py-3 pr-4">Período</th>
              <th className="py-3 pr-4">Estado</th>
              <th className="py-3 pr-4">Colaboradores</th>
              <th className="py-3 pr-4">Paquetes</th>
              <th className="py-3 pr-4">Sueldo base (total)</th>
              <th className="py-3 pr-4">Variable comercial</th>
              <th className="py-3 pr-4">Semana corrida</th>
              <th className="py-3 pr-4">Bruto total</th>
              <th className="py-3 pr-4">Descuentos</th>
              <th className="py-3 pr-4">Neto total</th>
              <th className="py-3 pr-4 text-right">Acciones</th>
            </tr>
          </thead>
          <tbody>
            {payrollRuns.map((run) => (
              <tr key={run.id} className={`border-b border-border/70 ${run.status === "ANNULLED" ? "opacity-40" : ""}`}>
                <td className="py-3 pr-4 font-semibold">{formatPeriod(run.year, run.month)}</td>
                <td className="py-3 pr-4">{payrollStatusLabels[run.status]}</td>
                <td className="py-3 pr-4">
                  <span className="block font-semibold">{run.employee_count}</span>
                  <span className="block text-xs text-muted-foreground leading-tight">
                    {run.employee_results.map((e) => e.full_name).join(", ")}
                  </span>
                </td>
                <td className="py-3 pr-4">{run.package_count}</td>
                <td className="py-3 pr-4">{money(run.base_salary_total + run.fixed_gratification_total)}</td>
                <td className="py-3 pr-4">{money(run.point_bonus_total + run.sales_commission_total + run.quality_bonus_total)}</td>
                <td className="py-3 pr-4">{money(run.weekly_rest_total)}</td>
                <td className="py-3 pr-4 font-semibold">{money(run.taxable_gross_total)}</td>
                <td className="py-3 pr-4">{money(run.legal_discounts_total)}</td>
                <td className="py-3 pr-4 font-semibold">{money(run.net_payable_total)}</td>
                <td className="py-3 pr-4 text-right">
                  {run.status !== "ANNULLED" && (
                    <button type="button" onClick={() => onSelectRun(run.id)} className="rounded-lg border border-border px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground">
                      Ver detalle
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {payrollRuns.length === 0 && (
              <tr><td colSpan={11} className="py-10 text-center text-muted-foreground">No hay liquidaciones generadas.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </SectionCard>
  );
}
