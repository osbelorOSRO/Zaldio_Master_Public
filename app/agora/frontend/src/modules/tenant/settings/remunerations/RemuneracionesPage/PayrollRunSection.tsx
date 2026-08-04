import { type ReactElement } from "react";
import { Ban, CheckCircle2, Save } from "lucide-react";
import type { PayrollRun } from "../types/commissionPackage";
import { EmployeeResultCard } from "./EmployeeResultCard";
import { SectionCard } from "./SectionCard";
import { formatPeriod, money, payrollStatusLabels } from "./shared";

type PayrollRunSectionProps = {
  year: number;
  month: number;
  payrollRuns: PayrollRun[];
  selectedPayrollRunId: number | null;
  selectedPayrollRun: PayrollRun | null;
  payrollRunLoading: boolean;
  componentSavingId: number | null;
  onSelectRun: (id: number) => void;
  onGeneratePayroll: () => void;
  onApproveRun: (run: PayrollRun) => void;
  onAnnulRun: (run: PayrollRun) => void;
  onApplyVacationBonus: (run: PayrollRun, employeeResultId: number) => void;
  onApplyLegalDeductions: (run: PayrollRun, employeeResultId: number) => void;
  onUpdateComponent: (componentId: number, amount: number) => void;
};

export function PayrollRunSection({
  year,
  month,
  payrollRuns,
  selectedPayrollRunId,
  selectedPayrollRun,
  payrollRunLoading,
  componentSavingId,
  onSelectRun,
  onGeneratePayroll,
  onApproveRun,
  onAnnulRun,
  onApplyVacationBonus,
  onApplyLegalDeductions,
  onUpdateComponent,
}: PayrollRunSectionProps) {
  return (
    <SectionCard
      title="Liquidación del período"
      description={`Genera o actualiza el borrador de liquidación para ${formatPeriod(year, month)}. Requiere que los paquetes de comisión del período estén aprobados y que la liquidación del mes anterior exista.`}
    >
      <div className="mb-4">
        <button type="button" onClick={onGeneratePayroll} disabled={payrollRunLoading} className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50">
          <Save size={16} /> {payrollRunLoading ? "Generando..." : `Generar/actualizar borrador ${formatPeriod(year, month)}`}
        </button>
      </div>

      {payrollRuns.filter((r) => r.status !== "ANNULLED").length > 0 && (
        <div className="mb-4 flex flex-wrap gap-2">
          {payrollRuns.reduce<ReactElement[]>((acc, run) => {
            if (run.status !== "ANNULLED") {
              acc.push(
                <button key={run.id} type="button" onClick={() => onSelectRun(run.id)} className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${selectedPayrollRunId === run.id ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:text-foreground"}`}>
                  {formatPeriod(run.year, run.month)} · {payrollStatusLabels[run.status]}
                </button>
              );
            }
            return acc;
          }, [])}
        </div>
      )}

      {selectedPayrollRun ? (
        <div className="rounded-xl border border-border bg-background p-4">
          <div className="mb-4 flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
            <div>
              <h3 className="font-semibold">Detalle {formatPeriod(selectedPayrollRun.year, selectedPayrollRun.month)}</h3>
              <p className="text-sm text-muted-foreground">Solo los componentes manuales son editables mientras la liquidación esté en borrador.</p>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <span className="rounded-lg border border-border px-3 py-2"><span className="block text-xs text-muted-foreground">Estado</span><strong>{payrollStatusLabels[selectedPayrollRun.status]}</strong></span>
              <span className="rounded-lg border border-border px-3 py-2"><span className="block text-xs text-muted-foreground">Bruto</span><strong>{money(selectedPayrollRun.taxable_gross_total)}</strong></span>
              <span className="rounded-lg border border-border px-3 py-2"><span className="block text-xs text-muted-foreground">Neto estimado</span><strong>{money(selectedPayrollRun.net_payable_total)}</strong></span>
              <div className="flex gap-2">
                <button type="button" onClick={() => onApproveRun(selectedPayrollRun)} disabled={payrollRunLoading || (selectedPayrollRun.status !== "DRAFT" && selectedPayrollRun.status !== "CALCULATED")} className="inline-flex items-center gap-1 rounded-lg border border-border px-3 py-1.5 text-xs text-foreground disabled:opacity-40">
                  <CheckCircle2 size={14} /> Aprobar
                </button>
                <button type="button" onClick={() => onAnnulRun(selectedPayrollRun)} disabled={payrollRunLoading || selectedPayrollRun.status === "PAID" || selectedPayrollRun.status === "ANNULLED"} className="inline-flex items-center gap-1 rounded-lg border border-border px-3 py-1.5 text-xs text-muted-foreground hover:text-destructive disabled:opacity-40">
                  <Ban size={14} /> Anular
                </button>
              </div>
            </div>
          </div>

          <div className="space-y-4">
            {selectedPayrollRun.employee_results.map((employee) => (
              <EmployeeResultCard
                key={employee.id}
                employee={employee}
                runStatus={selectedPayrollRun.status}
                payrollRunLoading={payrollRunLoading}
                componentSavingId={componentSavingId}
                onApplyVacationBonus={(employeeResultId) => onApplyVacationBonus(selectedPayrollRun, employeeResultId)}
                onApplyLegalDeductions={(employeeResultId) => onApplyLegalDeductions(selectedPayrollRun, employeeResultId)}
                onUpdateComponent={onUpdateComponent}
              />
            ))}
            {selectedPayrollRun.employee_results.length === 0 && (
              <p className="py-8 text-center text-sm text-muted-foreground">Esta liquidación no tiene colaboradores.</p>
            )}
          </div>
        </div>
      ) : (
        <p className="py-8 text-center text-sm text-muted-foreground">
          Selecciona una liquidación de arriba o genera una nueva para el período {formatPeriod(year, month)}.
        </p>
      )}
    </SectionCard>
  );
}
