import apiClient from "@/lib/apiClient";
import { env } from "@/lib/env";
import type {
  CreatePrevisionesHistoryEntryDto,
  CreateSalaryHistoryEntryDto,
  CreateVacationLegalPeriodDto,
  CreateVacationRequestDto,
  EmployeePrevisionesHistory,
  EmployeeProfile,
  EmployeeSalaryHistory,
  EmployeeVacationLegalPeriod,
  UpsertEmployeeProfileDto,
} from "../types/employeeProfile";

const API_URL = env.apiUrl;

export const obtenerPerfilesLaborales = async (): Promise<EmployeeProfile[]> => {
  const response = await apiClient.get(`${API_URL}/api/panel/remunerations/employees`);
  return response.data;
};

export const guardarPerfilLaboral = async (
  userId: number,
  dto: UpsertEmployeeProfileDto,
): Promise<EmployeeProfile> => {
  const response = await apiClient.put(`${API_URL}/api/panel/remunerations/employees/${userId}`, dto);
  return response.data;
};

export const eliminarPerfilLaboral = async (userId: number): Promise<void> => {
  await apiClient.delete(`${API_URL}/api/panel/remunerations/employees/${userId}`);
};

// ── Historial salarial ──────────────────────────────────────────────────────

export const obtenerHistorialSalarial = async (userId: number): Promise<EmployeeSalaryHistory[]> => {
  const response = await apiClient.get(`${API_URL}/api/panel/remunerations/employees/${userId}/salary-history`);
  return response.data;
};

export const agregarHistorialSalarial = async (
  userId: number,
  dto: CreateSalaryHistoryEntryDto,
): Promise<EmployeeSalaryHistory> => {
  const response = await apiClient.post(
    `${API_URL}/api/panel/remunerations/employees/${userId}/salary-history`,
    dto,
  );
  return response.data;
};

export const eliminarHistorialSalarial = async (id: number): Promise<void> => {
  await apiClient.delete(`${API_URL}/api/panel/remunerations/employees/salary-history/${id}`);
};

// ── Historial de previsiones ─────────────────────────────────────────────────

export const obtenerHistorialPrevisiones = async (userId: number): Promise<EmployeePrevisionesHistory[]> => {
  const response = await apiClient.get(`${API_URL}/api/panel/remunerations/employees/${userId}/previsiones-history`);
  return response.data;
};

export const agregarHistorialPrevisiones = async (
  userId: number,
  dto: CreatePrevisionesHistoryEntryDto,
): Promise<EmployeePrevisionesHistory> => {
  const response = await apiClient.post(
    `${API_URL}/api/panel/remunerations/employees/${userId}/previsiones-history`,
    dto,
  );
  return response.data;
};

export const eliminarHistorialPrevisiones = async (id: number): Promise<void> => {
  await apiClient.delete(`${API_URL}/api/panel/remunerations/employees/previsiones-history/${id}`);
};

// ── Períodos legales de vacaciones ───────────────────────────────────────────

export const obtenerPeriodosVacaciones = async (userId: number): Promise<EmployeeVacationLegalPeriod[]> => {
  const response = await apiClient.get(`${API_URL}/api/panel/remunerations/employees/${userId}/vacation-periods`);
  return response.data;
};

export const crearPeriodoVacaciones = async (
  userId: number,
  dto: CreateVacationLegalPeriodDto,
): Promise<EmployeeVacationLegalPeriod> => {
  const response = await apiClient.post(
    `${API_URL}/api/panel/remunerations/employees/${userId}/vacation-periods`,
    dto,
  );
  return response.data;
};

export const eliminarPeriodoVacaciones = async (id: number): Promise<void> => {
  await apiClient.delete(`${API_URL}/api/panel/remunerations/employees/vacation-periods/${id}`);
};

// ── Solicitudes de vacaciones ────────────────────────────────────────────────

export const crearSolicitudVacaciones = async (
  userId: number,
  dto: CreateVacationRequestDto,
): Promise<EmployeeVacationLegalPeriod> => {
  const response = await apiClient.post(
    `${API_URL}/api/panel/remunerations/employees/${userId}/vacation-requests`,
    dto,
  );
  return response.data;
};

export const anularSolicitudVacaciones = async (id: number): Promise<void> => {
  await apiClient.post(`${API_URL}/api/panel/remunerations/employees/vacation-requests/${id}/annul`, {});
};
