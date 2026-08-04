import apiClient, { getErrorMessage } from "@/lib/apiClient";
import type {
  CreateStageTemplateInput,
  StageTemplate,
  UpdateStageTemplateInput,
} from "@/types/stageTemplates";

import { env } from "@/lib/env";
const API_URL = env.apiUrl;

export const listStageTemplates = async (stageActual?: string): Promise<StageTemplate[]> => {
  const params = stageActual ? `?stageActual=${encodeURIComponent(stageActual)}` : "";
  try {
    const response = await apiClient.get<StageTemplate[]>(`${API_URL}/api/panel/stages${params}`);
    return response.data;
  } catch (error) {
    throw new Error(getErrorMessage(error, "No se pudieron cargar los stage templates"));
  }
};

export const createStageTemplate = async (
  payload: CreateStageTemplateInput,
): Promise<StageTemplate> => {
  try {
    const response = await apiClient.post<StageTemplate>(`${API_URL}/api/panel/stages`, payload);
    return response.data;
  } catch (error) {
    throw new Error(getErrorMessage(error, "Error al crear stage template"));
  }
};

export const updateStageTemplate = async (
  id: string,
  payload: UpdateStageTemplateInput,
): Promise<StageTemplate> => {
  try {
    const response = await apiClient.patch<StageTemplate>(`${API_URL}/api/panel/stages/${id}`, payload);
    return response.data;
  } catch (error) {
    throw new Error(getErrorMessage(error, "Error al actualizar stage template"));
  }
};

export const deleteStageTemplate = async (id: string): Promise<void> => {
  try {
    await apiClient.delete(`${API_URL}/api/panel/stages/${id}`);
  } catch (error) {
    throw new Error(getErrorMessage(error, "Error al eliminar stage template"));
  }
};
