import { Calculator } from "lucide-react";
import type { PayrollEmployeeResult, PayrollRunStatus } from "../types/commissionPackage";
import { INPUT_CLS, money } from "./shared";

type EmployeeResultCardProps = {
  employee: PayrollEmployeeResult;
  runStatus: PayrollRunStatus;
  payrollRunLoading: boolean;
  componentSavingId: number | null;
  onApplyVacationBonus: (employeeResultId: number) => void;
  onApplyLegalDeductions: (employeeResultId: number) => void;
  onUpdateComponent: (componentId: number, amount: number) => void;
};

export function EmployeeResultCard({
  employee,
  runStatus,
  payrollRunLoading,
  componentSavingId,
  onApplyVacationBonus,
  onApplyLegalDeductions,
  onUpdateComponent,
}: EmployeeResultCardProps) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="mb-3 flex items-center justify-between">
        <div>
          <h4 className="font-semibold">{employee.full_name}</h4>
          <p className="text-xs text-muted-foreground">{employee.run ?? employee.username}</p>
        </div>
        <span className="text-sm"><span className="text-muted-foreground">Neto: </span><strong>{money(employee.net_payable_estimate)}</strong></span>
      </div>
      <div className="mb-3 flex flex-wrap gap-2">
        <button type="button" onClick={() => onApplyVacationBonus(employee.id)} disabled={payrollRunLoading || runStatus !== "DRAFT"} className="inline-flex items-center gap-2 rounded-lg border border-primary/40 px-3 py-1.5 text-xs font-semibold text-primary hover:bg-primary/10 disabled:opacity-40">
          <Calculator size={14} /> Calcular bono vacaciones
        </button>
        <button type="button" onClick={() => onApplyLegalDeductions(employee.id)} disabled={payrollRunLoading || runStatus !== "DRAFT"} className="inline-flex items-center gap-2 rounded-lg border border-primary/40 px-3 py-1.5 text-xs font-semibold text-primary hover:bg-primary/10 disabled:opacity-40">
          <Calculator size={14} /> Calcular descuentos legales
        </button>
      </div>
      <div className="grid gap-3 md:grid-cols-4">
        {employee.components.map((component) => {
          const canEdit = component.editable && runStatus === "DRAFT";
          return (
            <label key={`${component.id}-${component.amount}`} className="space-y-1 text-sm">
              <span className="text-muted-foreground">{component.label}</span>
              <input
                className={INPUT_CLS}
                type="number"
                min={0}
                defaultValue={component.amount}
                disabled={!canEdit || componentSavingId === component.id}
                onBlur={(e) => {
                  const amount = Number(e.currentTarget.value);
                  if (Number.isFinite(amount) && amount !== component.amount) {
                    onUpdateComponent(component.id, Math.max(0, Math.round(amount)));
                  }
                }}
              />
            </label>
          );
        })}
      </div>
      {employee.warnings.length > 0 && (
        <p className="mt-3 text-xs text-foreground">{employee.warnings.join(" ")}</p>
      )}
    </div>
  );
}
