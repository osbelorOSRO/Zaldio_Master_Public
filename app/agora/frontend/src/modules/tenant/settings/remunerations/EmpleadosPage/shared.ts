import type { Usuario } from "@/modules/tenant/settings/access/types/usuario";
import type {
  EmployeeRoleType,
  EmployeeStatus,
  EmploymentContractType,
  EmploymentModality,
  UpsertEmployeeProfileDto,
} from "../types/employeeProfile";

export const INPUT_CLS = "w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary";
export const SELECT_CLS = "w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary";

export const statusLabels: Record<EmployeeStatus, string> = {
  ACTIVE: "Activo",
  SUSPENDED: "Suspendido",
  TERMINATED: "Desvinculado",
};

export const roleLabels: Record<EmployeeRoleType, string> = {
  SELLER: "Vendedor",
  SUPERVISOR: "Supervisor",
  ADMINISTRATIVE: "Administrativo",
};

export const modalityLabels: Record<EmploymentModality, string> = {
  PART_TIME: "Part-time",
  FULL_TIME: "Full-time",
};

export const contractTypeLabels: Record<EmploymentContractType, string> = {
  INDEFINITE: "Indefinido",
  FIXED_TERM: "Plazo fijo",
  WORK_OR_SERVICE: "Obra o faena",
};

export const defaultContractForm = (): UpsertEmployeeProfileDto => ({
  status: "ACTIVE",
  role_type: "SELLER",
  supervisor_user_id: null,
  hire_date: null,
  contract_type: "INDEFINITE",
  payment_modality: "PART_TIME",
  weekly_hours: 20,
  base_salary: 270000,
  fixed_gratification: 12000,
  health_provider: "",
  pension_provider: "",
  compensation_fund: "",
  unemployment_insurance: "",
  mutual_provider: "",
});

export const displayUser = (u: Pick<Usuario, "username" | "nombre" | "apellido">) => {
  const name = [u.nombre, u.apellido].filter(Boolean).join(" ").trim();
  return name || u.username;
};

export const toDateInput = (value: string | null | undefined) => value?.slice(0, 10) ?? "";
export const formatCLP = (n: number) => `$${n.toLocaleString("es-CL")}`;
export const today = () => new Date().toISOString().slice(0, 10);
