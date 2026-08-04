import apiClient, { getErrorMessage } from "@/lib/apiClient";
import { env } from "@/lib/env";

const API_URL = `${env.apiUrl}/api/reportes`;

export type ReportCatalogItem = {
  id: string;
  nombre: string;
  formatos: string[];
  filtros: string[];
};

export const listarReportes = async (): Promise<ReportCatalogItem[]> => {
  try {
    const response = await apiClient.get<ReportCatalogItem[]>(API_URL);
    return response.data;
  } catch (error) {
    throw new Error(getErrorMessage(error, "No se pudo obtener el catálogo de reportes"));
  }
};

export const obtenerReporteJson = async (
  reportId: string,
  filtros: Record<string, string>
): Promise<{ total: number; rows: Record<string, unknown>[] }> => {
  const params = new URLSearchParams({ ...filtros, format: "json" });
  try {
    const response = await apiClient.get<{ total: number; rows: Record<string, unknown>[] }>(
      `${API_URL}/${reportId}?${params.toString()}`,
    );
    return response.data;
  } catch (error) {
    throw new Error(getErrorMessage(error, "No se pudo obtener el reporte"));
  }
};

export const descargarReporteCsv = async (
  reportId: string,
  filtros: Record<string, string>
): Promise<void> => {
  const params = new URLSearchParams({
    ...filtros,
    format: "csv",
  });

  let blob: Blob;
  try {
    const response = await apiClient.get<Blob>(`${API_URL}/${reportId}?${params.toString()}`, {
      responseType: "blob",
    });
    blob = response.data;
  } catch (error) {
    throw new Error(getErrorMessage(error, "No se pudo descargar el CSV"));
  }

  const url = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${reportId}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
};
