import apiClient, { getErrorMessage } from "@/lib/apiClient";

import { env } from "@/lib/env";
const API_URL = env.apiUrl;

export type FcaConfig = {
  enabled?: string | null;
  display_name?: string | null;
  fb_backend_url?: string | null;
  fb_user_id?: string | null;
  fb_user_name?: string | null;
  app_state?: string | null;
};

export type FcaMqttStatus = {
  sessionKey?: string;
  mqtt_connected: boolean | null;
  event?: 'connected' | 'disconnected' | 'cycling';
  fb_user_id?: string | null;
  fb_user_name?: string | null;
  updated_at?: string;
};

// ─── Multi-sesión ─────────────────────────────────────────────────────────────

export type FcaSession = {
  session_key: string;
  display_name?: string | null;
  enabled?: boolean;
  fb_user_id?: string | null;
  fb_user_name?: string | null;
  app_state?: string | null;
  updated_at?: string | null;
};

export type CreateFcaSessionInput = {
  session_key: string;
  display_name?: string;
  enabled?: boolean;
  app_state?: string;
};

const SESSIONS_URL = `${API_URL}/api/panel/facebook-settings/sessions`;

export const listFcaSessions = async (): Promise<FcaSession[]> => {
  try {
    const response = await apiClient.get<FcaSession[]>(SESSIONS_URL);
    return response.data;
  } catch (error) {
    throw new Error(getErrorMessage(error, "No se pudieron cargar las sesiones FCA"));
  }
};

export const createFcaSession = async (payload: CreateFcaSessionInput): Promise<FcaSession> => {
  try {
    const response = await apiClient.post<FcaSession>(SESSIONS_URL, payload);
    return response.data;
  } catch (error) {
    throw new Error(getErrorMessage(error, "No se pudo crear la sesión FCA"));
  }
};

export const updateFcaSession = async (
  sessionKey: string,
  payload: Partial<CreateFcaSessionInput>,
): Promise<FcaSession> => {
  try {
    const response = await apiClient.patch<FcaSession>(
      `${SESSIONS_URL}/${encodeURIComponent(sessionKey)}`,
      payload,
    );
    return response.data;
  } catch (error) {
    throw new Error(getErrorMessage(error, "No se pudo actualizar la sesión FCA"));
  }
};

export const deleteFcaSession = async (sessionKey: string): Promise<void> => {
  try {
    await apiClient.delete(`${SESSIONS_URL}/${encodeURIComponent(sessionKey)}`);
  } catch (error) {
    throw new Error(getErrorMessage(error, "No se pudo eliminar la sesión FCA"));
  }
};

export const revealFcaSessionField = async (
  sessionKey: string,
  field: string,
): Promise<string | null> => {
  try {
    const response = await apiClient.get<{ value: string | null }>(
      `${SESSIONS_URL}/${encodeURIComponent(sessionKey)}/reveal/${field}`,
    );
    return response.data?.value ?? null;
  } catch (error) {
    throw new Error(getErrorMessage(error, "No se pudo revelar el campo"));
  }
};
