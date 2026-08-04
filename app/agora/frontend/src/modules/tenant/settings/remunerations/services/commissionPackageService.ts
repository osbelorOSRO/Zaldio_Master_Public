import apiClient from "@/lib/apiClient";
import { env } from "@/lib/env";
import type {
  CommissionPackage,
  LegalDeductionRule,
  PayrollRun,
  UpsertLegalDeductionRuleDto,
  VacationPeriod,
  WeeklyRestPreview,
} from "../types/commissionPackage";

const API_URL = env.apiUrl;
const BASE = `${API_URL}/api/panel/remunerations/commission-packages`;

export const obtenerPaquetesComision = async (): Promise<CommissionPackage[]> => {
  const response = await apiClient.get(BASE);
  return response.data;
};

export const generarPaqueteComision = async (
  year: number,
  month: number,
): Promise<CommissionPackage> => {
  const response = await apiClient.post(
    `${BASE}/generate`,
    { year, month },
  );
  return response.data;
};

export const aprobarPaqueteComision = async (id: number): Promise<CommissionPackage> => {
  const response = await apiClient.post(`${BASE}/${id}/approve`, {});
  return response.data;
};

export const anularPaqueteComision = async (id: number): Promise<CommissionPackage> => {
  const response = await apiClient.post(`${BASE}/${id}/annul`, {});
  return response.data;
};

export const actualizarBonoCalidadPaquete = async (
  packageId: number,
  employeeProfileId: number,
  amount: number,
): Promise<CommissionPackage> => {
  const response = await apiClient.patch(
    `${BASE}/${packageId}/employees/${employeeProfileId}/quality-bonus`,
    { amount },
  );
  return response.data;
};

export const obtenerPreviewSemanaCorrida = async (
  packageId: number,
): Promise<WeeklyRestPreview> => {
  const response = await apiClient.get(`${API_URL}/api/panel/remunerations/weekly-rest-preview`, {
    params: { packageId },
  });
  return response.data;
};

export const obtenerLiquidacionesMensuales = async (): Promise<PayrollRun[]> => {
  const response = await apiClient.get(`${API_URL}/api/panel/remunerations/payroll-runs`);
  return response.data;
};

export const generarLiquidacionMensual = async (
  year: number,
  month: number,
): Promise<PayrollRun> => {
  const response = await apiClient.post(
    `${API_URL}/api/panel/remunerations/payroll-runs/generate`,
    { year, month },
  );
  return response.data;
};

export const actualizarComponenteLiquidacion = async (
  id: number,
  amount: number,
): Promise<PayrollRun> => {
  const response = await apiClient.patch(
    `${API_URL}/api/panel/remunerations/payroll-components/${id}`,
    { amount },
  );
  return response.data;
};

export const obtenerReglasDescuentosLegales = async (): Promise<LegalDeductionRule[]> => {
  const response = await apiClient.get(`${API_URL}/api/panel/remunerations/legal-deduction-rules`);
  return response.data;
};

export const crearReglaDescuentoLegal = async (
  dto: UpsertLegalDeductionRuleDto,
): Promise<LegalDeductionRule> => {
  const response = await apiClient.post(
    `${API_URL}/api/panel/remunerations/legal-deduction-rules`,
    dto,
  );
  return response.data;
};

export const actualizarReglaDescuentoLegal = async (
  id: number,
  dto: UpsertLegalDeductionRuleDto,
): Promise<LegalDeductionRule> => {
  const response = await apiClient.patch(
    `${API_URL}/api/panel/remunerations/legal-deduction-rules/${id}`,
    dto,
  );
  return response.data;
};

export const eliminarReglaDescuentoLegal = async (id: number): Promise<void> => {
  await apiClient.delete(`${API_URL}/api/panel/remunerations/legal-deduction-rules/${id}`);
};

export const aprobarLiquidacionMensual = async (id: number): Promise<PayrollRun> => {
  const response = await apiClient.post(
    `${API_URL}/api/panel/remunerations/payroll-runs/${id}/approve`,
    {},
  );
  return response.data;
};

export const anularLiquidacionMensual = async (id: number): Promise<PayrollRun> => {
  const response = await apiClient.post(
    `${API_URL}/api/panel/remunerations/payroll-runs/${id}/annul`,
    {},
  );
  return response.data;
};

export const obtenerVacaciones = async (
  year: number,
  month: number,
): Promise<VacationPeriod[]> => {
  const response = await apiClient.get(`${API_URL}/api/panel/remunerations/vacations`, {
    params: { year, month },
  });
  return response.data;
};

export const crearVacaciones = async (dto: {
  user_id: number;
  start_date: string;
  end_date: string;
  notes?: string;
}): Promise<VacationPeriod> => {
  const response = await apiClient.post(`${API_URL}/api/panel/remunerations/vacations`, dto);
  return response.data;
};

export const anularVacaciones = async (id: number): Promise<VacationPeriod> => {
  const response = await apiClient.post(
    `${API_URL}/api/panel/remunerations/vacations/${id}/annul`,
    {},
  );
  return response.data;
};

export const aplicarBonoVacaciones = async (
  payrollRunId: number,
  payrollEmployeeResultId: number,
  manualAmount?: number,
): Promise<PayrollRun> => {
  const response = await apiClient.post(
    `${API_URL}/api/panel/remunerations/payroll-runs/${payrollRunId}/apply-vacation-bonus`,
    {
      payroll_employee_result_id: payrollEmployeeResultId,
      ...(manualAmount === undefined ? {} : { manual_amount: manualAmount }),
    },
  );
  return response.data;
};

export const aplicarDescuentosLegales = async (
  payrollRunId: number,
  payrollEmployeeResultId: number,
): Promise<PayrollRun> => {
  const response = await apiClient.post(
    `${API_URL}/api/panel/remunerations/payroll-runs/${payrollRunId}/apply-legal-deductions`,
    { payroll_employee_result_id: payrollEmployeeResultId },
  );
  return response.data;
};
