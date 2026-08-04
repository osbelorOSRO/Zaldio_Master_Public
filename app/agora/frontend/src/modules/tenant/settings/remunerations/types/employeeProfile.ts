import type { Usuario } from "@/modules/tenant/settings/access/types/usuario";

export type EmployeeStatus = "ACTIVE" | "SUSPENDED" | "TERMINATED";
export type EmployeeRoleType = "SELLER" | "SUPERVISOR" | "ADMINISTRATIVE";
export type EmploymentModality = "PART_TIME" | "FULL_TIME";
export type EmploymentContractType = "INDEFINITE" | "FIXED_TERM" | "WORK_OR_SERVICE";

export interface EmployeeProfile {
  id: number;
  user_id: number;
  status: EmployeeStatus;
  role_type: EmployeeRoleType;
  supervisor_user_id: number | null;
  hire_date: string | null;
  contract_type: EmploymentContractType;
  payment_modality: EmploymentModality;
  weekly_hours: number;
  base_salary: number;
  fixed_gratification: number;
  health_provider: string | null;
  pension_provider: string | null;
  compensation_fund: string | null;
  unemployment_insurance: string | null;
  mutual_provider: string | null;
  created_at: string;
  updated_at: string;
  user: Pick<Usuario, "id" | "username" | "nombre" | "apellido" | "run" | "email" | "telefono"> & {
    cancelado: boolean;
  };
  supervisor: Pick<Usuario, "id" | "username" | "nombre" | "apellido" | "run"> | null;
}

export interface EmployeeSalaryHistory {
  id: number;
  employee_profile_id: number;
  effective_from: string;
  base_salary: number;
  fixed_gratification: number;
  notes: string | null;
  created_at: string;
}

export interface EmployeePrevisionesHistory {
  id: number;
  employee_profile_id: number;
  effective_from: string;
  health_provider: string | null;
  pension_provider: string | null;
  compensation_fund: string | null;
  unemployment_insurance: string | null;
  mutual_provider: string | null;
  notes: string | null;
  created_at: string;
}

export interface EmployeeVacationRequest {
  id: number;
  legal_period_id: number;
  employee_profile_id: number;
  start_date: string;
  end_date: string;
  working_days_count: number;
  status: "ACTIVE" | "ANNULLED";
  notes: string | null;
  created_at: string;
}

export interface EmployeeVacationLegalPeriod {
  id: number;
  employee_profile_id: number;
  period_start: string;
  period_end: string;
  total_days: number;
  notes: string | null;
  created_at: string;
  days_used: number;
  days_available: number;
  requests: EmployeeVacationRequest[];
}

export type CreateSalaryHistoryEntryDto = {
  effective_from: string;
  base_salary: number;
  fixed_gratification: number;
  notes?: string | null;
};

export type CreatePrevisionesHistoryEntryDto = {
  effective_from: string;
  health_provider?: string | null;
  pension_provider?: string | null;
  compensation_fund?: string | null;
  unemployment_insurance?: string | null;
  mutual_provider?: string | null;
  notes?: string | null;
};

export type CreateVacationLegalPeriodDto = {
  period_start: string;
  period_end: string;
  total_days: number;
  notes?: string | null;
};

export type CreateVacationRequestDto = {
  legal_period_id: number;
  start_date: string;
  end_date: string;
  notes?: string | null;
};

export type UpsertEmployeeProfileDto = {
  status?: EmployeeStatus;
  role_type?: EmployeeRoleType;
  supervisor_user_id?: number | null;
  hire_date?: string | null;
  contract_type?: EmploymentContractType;
  payment_modality?: EmploymentModality;
  weekly_hours?: number;
  base_salary?: number;
  fixed_gratification?: number;
  health_provider?: string | null;
  pension_provider?: string | null;
  compensation_fund?: string | null;
  unemployment_insurance?: string | null;
  mutual_provider?: string | null;
};
