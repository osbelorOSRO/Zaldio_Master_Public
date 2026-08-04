import apiClient, { getErrorMessage } from "@/lib/apiClient";

import { env } from "@/lib/env";
const API_URL = env.apiUrl;

export type MetaConfig = {
  app_id?: string | null;
  app_secret?: string | null;
  display_name?: string | null;
  namespace?: string | null;
  app_domains?: string | null;
  contact_email?: string | null;
  privacy_policy_url?: string | null;
  terms_of_service_url?: string | null;
  meta_verify_token?: string | null;
  meta_page_access_token?: string | null;
  meta_ig_verify_token?: string | null;
  meta_ig_access_token?: string | null;
  admin_access_token?: string | null;
  fanpage_id?: string | null;
};

export const getMetaConfig = async (): Promise<MetaConfig> => {
  try {
    const response = await apiClient.get<MetaConfig>(`${API_URL}/api/panel/meta-settings`);
    return response.data;
  } catch (error) {
    throw new Error(getErrorMessage(error, "No se pudo cargar la configuración Meta"));
  }
};

export const revealMetaField = async (field: string): Promise<string | null> => {
  try {
    const response = await apiClient.get<{ value: string | null }>(
      `${API_URL}/api/panel/meta-settings/reveal/${field}`,
    );
    return response.data?.value ?? null;
  } catch (error) {
    throw new Error(getErrorMessage(error, "No se pudo revelar el campo"));
  }
};

export const updateMetaConfig = async (payload: Partial<MetaConfig>): Promise<MetaConfig> => {
  try {
    const response = await apiClient.patch<MetaConfig>(`${API_URL}/api/panel/meta-settings`, payload);
    return response.data;
  } catch (error) {
    throw new Error(getErrorMessage(error, "Error al guardar configuración Meta"));
  }
};
