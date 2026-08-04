import apiClient, { getErrorMessage } from "@/lib/apiClient";
import { env } from "@/lib/env";

const API_URL = env.apiUrl;
const BASE = `${API_URL}/api/panel/integration-config`;

export type IntegrationType = "WHATSAPP" | "META_PAGE" | "META_INSTAGRAM" | "FCA";

export type IntegrationConfig = {
  id: number;
  integration_type: IntegrationType;
  welcome_enabled: boolean;
  welcome_text: string | null;
  simplifica_enabled: boolean;
  enabled_tramites: string[] | null;
  updated_at: string;
};

export type UpdateIntegrationConfigPayload = Partial<
  Omit<IntegrationConfig, "id" | "integration_type" | "updated_at">
>;

export const getAllIntegrationConfigs = async (): Promise<IntegrationConfig[]> => {
  try {
    const response = await apiClient.get<IntegrationConfig[]>(BASE);
    return response.data;
  } catch (error) {
    throw new Error(getErrorMessage(error, "No se pudo cargar la configuración de integraciones"));
  }
};

export const getIntegrationConfig = async (type: IntegrationType): Promise<IntegrationConfig> => {
  try {
    const response = await apiClient.get<IntegrationConfig>(`${BASE}/${type}`);
    return response.data;
  } catch (error) {
    throw new Error(getErrorMessage(error, `No se pudo cargar la config de ${type}`));
  }
};

export const updateIntegrationConfig = async (
  type: IntegrationType,
  payload: UpdateIntegrationConfigPayload,
): Promise<IntegrationConfig> => {
  try {
    const response = await apiClient.patch<IntegrationConfig>(`${BASE}/${type}`, payload);
    return response.data;
  } catch (error) {
    throw new Error(getErrorMessage(error, `No se pudo actualizar la config de ${type}`));
  }
};
