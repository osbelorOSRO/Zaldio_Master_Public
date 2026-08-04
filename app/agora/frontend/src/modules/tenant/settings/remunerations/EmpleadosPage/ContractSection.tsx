import { type ReactElement } from "react";
import { Save, Users } from "lucide-react";
import type {
  EmployeeProfile,
  EmployeeRoleType,
  EmployeeStatus,
  EmploymentContractType,
  EmploymentModality,
  UpsertEmployeeProfileDto,
} from "../types/employeeProfile";
import { contractTypeLabels, displayUser, INPUT_CLS, modalityLabels, roleLabels, SELECT_CLS, statusLabels } from "./shared";
import { SectionHeader } from "./SectionHeader";

interface ContractSectionProps {
  editingProfile: EmployeeProfile;
  contractForm: UpsertEmployeeProfileDto;
  contractSaving: boolean;
  isNewProfile: boolean;
  supervisors: EmployeeProfile[];
  onChange: <K extends keyof UpsertEmployeeProfileDto>(key: K, value: UpsertEmployeeProfileDto[K]) => void;
  onCancel: () => void;
  onSave: () => void;
}

export function ContractSection({
  editingProfile,
  contractForm,
  contractSaving,
  isNewProfile,
  supervisors,
  onChange,
  onCancel,
  onSave,
}: ContractSectionProps) {
  return (
    <div className="rounded-2xl border border-border bg-card p-5">
      <SectionHeader
        icon={<Users size={18} />}
        title="Datos del contrato"
        description="Rol, modalidad, tipo de contrato y fechas. No incluye remuneración ni previsiones."
        action={
          <div className="flex gap-2">
            <button type="button" onClick={onCancel} className="rounded-xl border border-border px-4 py-2 text-sm">Cancelar</button>
            <button type="button" onClick={onSave} disabled={contractSaving} className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50">
              <Save size={16} /> {contractSaving ? "Guardando..." : "Guardar contrato"}
            </button>
          </div>
        }
      />
      <div className="grid gap-4 md:grid-cols-3">
        <label className="space-y-1 text-sm">
          <span className="text-muted-foreground">Estado</span>
          <select className={SELECT_CLS} value={contractForm.status} onChange={(e) => onChange("status", e.target.value as EmployeeStatus)}>
            {Object.entries(statusLabels).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span className="text-muted-foreground">Rol laboral</span>
          <select className={SELECT_CLS} value={contractForm.role_type} onChange={(e) => onChange("role_type", e.target.value as EmployeeRoleType)}>
            {Object.entries(roleLabels).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span className="text-muted-foreground">Supervisor</span>
          <select className={SELECT_CLS} value={contractForm.supervisor_user_id ?? ""} onChange={(e) => onChange("supervisor_user_id", e.target.value ? Number(e.target.value) : null)}>
            <option value="">Sin supervisor</option>
            {supervisors.reduce<ReactElement[]>((acc, s) => {
              if (s.user_id !== editingProfile.user_id) {
                acc.push(<option key={s.user_id} value={s.user_id}>{displayUser(s.user)}</option>);
              }
              return acc;
            }, [])}
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span className="text-muted-foreground">Fecha ingreso</span>
          <input className={INPUT_CLS} type="date" value={contractForm.hire_date ?? ""} onChange={(e) => onChange("hire_date", e.target.value || null)} />
        </label>
        <label className="space-y-1 text-sm">
          <span className="text-muted-foreground">Tipo contrato</span>
          <select className={SELECT_CLS} value={contractForm.contract_type ?? "INDEFINITE"} onChange={(e) => onChange("contract_type", e.target.value as EmploymentContractType)}>
            {Object.entries(contractTypeLabels).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span className="text-muted-foreground">Modalidad</span>
          <select className={SELECT_CLS} value={contractForm.payment_modality} onChange={(e) => onChange("payment_modality", e.target.value as EmploymentModality)}>
            {Object.entries(modalityLabels).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span className="text-muted-foreground">Horas semanales</span>
          <input className={INPUT_CLS} type="number" min={1} max={45} value={contractForm.weekly_hours ?? 20} onChange={(e) => onChange("weekly_hours", Number(e.target.value))} />
        </label>
      </div>

      {isNewProfile && (
        <div className="mt-5 border-t border-border pt-5">
          <p className="mb-3 text-sm font-semibold text-muted-foreground">Remuneración y previsiones iniciales <span className="text-xs font-normal">(solo en creación — luego se modifican por historial)</span></p>
          <div className="grid gap-4 md:grid-cols-3">
            <label className="space-y-1 text-sm"><span className="text-muted-foreground">Sueldo base</span><input className={INPUT_CLS} type="number" min={0} value={contractForm.base_salary ?? 0} onChange={(e) => onChange("base_salary", Number(e.target.value))} /></label>
            <label className="space-y-1 text-sm"><span className="text-muted-foreground">Gratificación fija</span><input className={INPUT_CLS} type="number" min={0} value={contractForm.fixed_gratification ?? 0} onChange={(e) => onChange("fixed_gratification", Number(e.target.value))} /></label>
            <label className="space-y-1 text-sm"><span className="text-muted-foreground">Salud</span><input className={INPUT_CLS} value={contractForm.health_provider ?? ""} onChange={(e) => onChange("health_provider", e.target.value)} placeholder="Ej. Fonasa A" /></label>
            <label className="space-y-1 text-sm"><span className="text-muted-foreground">AFP</span><input className={INPUT_CLS} value={contractForm.pension_provider ?? ""} onChange={(e) => onChange("pension_provider", e.target.value)} placeholder="Ej. AFP Uno" /></label>
            <label className="space-y-1 text-sm"><span className="text-muted-foreground">Caja compensación</span><input className={INPUT_CLS} value={contractForm.compensation_fund ?? ""} onChange={(e) => onChange("compensation_fund", e.target.value)} /></label>
            <label className="space-y-1 text-sm"><span className="text-muted-foreground">Cesantía</span><input className={INPUT_CLS} value={contractForm.unemployment_insurance ?? ""} onChange={(e) => onChange("unemployment_insurance", e.target.value)} /></label>
            <label className="space-y-1 text-sm"><span className="text-muted-foreground">Mutual / ASCH</span><input className={INPUT_CLS} value={contractForm.mutual_provider ?? ""} onChange={(e) => onChange("mutual_provider", e.target.value)} /></label>
          </div>
        </div>
      )}
    </div>
  );
}
