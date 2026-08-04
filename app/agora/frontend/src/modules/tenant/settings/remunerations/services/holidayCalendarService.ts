import apiClient from "@/lib/apiClient";
import { env } from "@/lib/env";
import type {
  HolidayCalendarEntry,
  ImportHolidaysResult,
  MonthlyCalendarSummary,
} from "../types/holidayCalendar";

const API_URL = env.apiUrl;
const BASE = `${API_URL}/api/panel/remunerations/holidays`;

export const obtenerFeriados = async (year: number): Promise<HolidayCalendarEntry[]> => {
  const response = await apiClient.get(BASE, {
    params: { year },
  });
  return response.data;
};

export const importarFeriadosCsv = async (
  year: number,
  csv: string,
  sourceLabel?: string,
): Promise<ImportHolidaysResult> => {
  const response = await apiClient.post(
    `${BASE}/import-csv`,
    { year, csv, source_label: sourceLabel },
  );
  return response.data;
};

export const obtenerResumenCalendarioMensual = async (
  year: number,
  month: number,
): Promise<MonthlyCalendarSummary> => {
  const response = await apiClient.get(`${API_URL}/api/panel/remunerations/calendar-summary`, {
    params: { year, month },
  });
  return response.data;
};
