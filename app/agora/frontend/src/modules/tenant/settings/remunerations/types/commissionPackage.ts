export type CommissionPackageStatus =
  | "CALCULATED"
  | "APPROVED"
  | "PACKAGED"
  | "LIQUIDATED"
  | "ANNULLED";

export interface CommissionPackage {
  id: number;
  origin_year: number;
  origin_month: number;
  payment_year: number;
  payment_month: number;
  status: CommissionPackageStatus;
  employee_count: number;
  sales_count: number;
  total_points: number;
  commissionable_points: number;
  point_bonus_total: number;
  sales_commission_total: number;
  quality_bonus_total: number;
  commercial_variable_total: number;
  calculated_at: string;
  approved_at: string | null;
  annulled_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface WeeklyRestPreview {
  package_id: number;
  origin_year: number;
  origin_month: number;
  payment_year: number;
  payment_month: number;
  labor_days_count: number;
  payable_non_working_days_count: number;
  employees: WeeklyRestEmployeePreview[];
  totals: {
    point_bonus: number;
    sales_commission: number;
    quality_bonus: number;
    commercial_variable: number;
    weekly_rest: number;
  };
}

export interface WeeklyRestEmployeePreview {
  user_id: number;
  employee_profile_id: number;
  username: string;
  full_name: string;
  run: string | null;
  point_bonus: number;
  sales_commission: number;
  quality_bonus: number;
  commercial_variable: number;
  weekly_rest: number;
}

export interface MonthlyPayrollPreview {
  year: number;
  month: number;
  policy: {
    commission_delay_months: 1;
    quality_bonus: "COMMISSION_PACKAGE_MANUAL";
    vacation_bonus: "MANUAL_PENDING";
    legal_discounts: "MANUAL_PENDING";
  };
  packages: CommissionPackage[];
  labor_days_count: number;
  payable_non_working_days_count: number;
  employees: MonthlyPayrollEmployeePreview[];
  totals: {
    base_salary: number;
    fixed_gratification: number;
    point_bonus: number;
    sales_commission: number;
    weekly_rest: number;
    quality_bonus: number;
    vacation_bonus: number;
    taxable_gross: number;
    legal_discounts: number;
    net_payable_estimate: number;
  };
}

export interface MonthlyPayrollEmployeePreview {
  user_id: number;
  employee_profile_id: number;
  username: string;
  full_name: string;
  run: string | null;
  base_salary: number;
  fixed_gratification: number;
  point_bonus: number;
  sales_commission: number;
  weekly_rest: number;
  quality_bonus: number;
  vacation_bonus: number;
  taxable_gross: number;
  legal_discounts: number;
  net_payable_estimate: number;
  package_ids: number[];
  warnings: string[];
}

export type PayrollRunStatus = "DRAFT" | "CALCULATED" | "APPROVED" | "PAID" | "ANNULLED";

export type PayrollComponentType =
  | "BASE_SALARY"
  | "FIXED_GRATIFICATION"
  | "POINT_BONUS"
  | "SALES_COMMISSION"
  | "WEEKLY_REST"
  | "QUALITY_BONUS"
  | "VACATION_BONUS"
  | "LEGAL_DISCOUNT"
  | "MANUAL_ADJUSTMENT";

export interface PayrollRun {
  id: number;
  year: number;
  month: number;
  status: PayrollRunStatus;
  employee_count: number;
  package_count: number;
  labor_days_count: number;
  payable_non_working_days_count: number;
  base_salary_total: number;
  fixed_gratification_total: number;
  point_bonus_total: number;
  sales_commission_total: number;
  weekly_rest_total: number;
  quality_bonus_total: number;
  vacation_bonus_total: number;
  taxable_gross_total: number;
  legal_discounts_total: number;
  net_payable_total: number;
  package_ids: number[];
  calculated_at: string;
  approved_at: string | null;
  paid_at: string | null;
  annulled_at: string | null;
  created_at: string;
  updated_at: string;
  employee_results: PayrollEmployeeResult[];
}

export interface PayrollEmployeeResult {
  id: number;
  employee_profile_id: number;
  user_id: number;
  username: string;
  full_name: string;
  run: string | null;
  base_salary: number;
  fixed_gratification: number;
  point_bonus: number;
  sales_commission: number;
  weekly_rest: number;
  quality_bonus: number;
  vacation_bonus: number;
  taxable_gross: number;
  legal_discounts: number;
  net_payable_estimate: number;
  package_ids: number[];
  warnings: string[];
  components: PayrollComponent[];
}

export interface PayrollComponent {
  id: number;
  type: PayrollComponentType;
  label: string;
  amount: number;
  taxable: boolean;
  editable: boolean;
  source: string;
}

export type VacationPeriodStatus = "ACTIVE" | "ANNULLED";

export interface VacationPeriod {
  id: number;
  employee_profile_id: number;
  user_id: number;
  start_date: string;
  end_date: string;
  status: VacationPeriodStatus;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export type LegalDeductionType = "AFP" | "HEALTH" | "UNEMPLOYMENT" | "OTHER";

export interface LegalDeductionRule {
  id: number;
  type: LegalDeductionType;
  provider_name: string;
  label: string;
  percentage: number;
  fixed_amount: number;
  taxable_base: string;
  effective_from: string;
  effective_to: string | null;
  active: boolean;
  created_at: string;
  updated_at: string;
}

export type UpsertLegalDeductionRuleDto = {
  type: LegalDeductionType;
  provider_name: string;
  label: string;
  percentage: number;
  fixed_amount?: number;
  taxable_base?: string;
  effective_from: string;
  effective_to?: string | null;
  active?: boolean;
};
