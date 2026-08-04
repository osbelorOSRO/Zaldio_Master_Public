import apiClient, { getErrorMessage, getErrorStatus } from "@/lib/apiClient";
import { env } from "@/lib/env";

const API = env.apiUrl;

export type StageHistoryEntry = {
  id: string;
  session_id: string;
  stage: string;
  nota: string | null;
  selected_option: string | null;
  next_stage: string | null;
  action: string;
  status: "pendiente" | "nota_guardada" | "avanzado" | "cerrado" | "archivado";
  created_by: number | null;
  created_at: string;
  updated_at: string;
};

export type StageOption = {
  id: string;
  label: string;
  next_stage: string;
  type: "normal" | "fallback";
};

export type ThreadStageControl = {
  session_id: string;
  stage_actual: string;
  historial: StageHistoryEntry[];
};

export type StageOptionsResult = {
  stage: string;
  options: StageOption[];
};

async function request<T>(fn: () => Promise<{ data: T }>): Promise<T> {
  try {
    const response = await fn();
    return response.data;
  } catch (error) {
    const status = getErrorStatus(error);
    throw new Error(getErrorMessage(error, status !== undefined ? `Error ${status}` : "Error en la solicitud"));
  }
}

export const getThreadStageControl = (sessionId: string) =>
  request<ThreadStageControl>(() =>
    apiClient.get(`${API}/api/panel/thread-stages/${encodeURIComponent(sessionId)}`),
  );

export const getStageOptions = (stage: string) =>
  request<StageOptionsResult>(() =>
    apiClient.get(`${API}/api/panel/thread-stages/options/${encodeURIComponent(stage)}`),
  );

export const saveStageNote = (sessionId: string, payload: { stage: string; nota: string }) =>
  request<{ ok: boolean }>(() =>
    apiClient.post(`${API}/api/panel/thread-stages/${encodeURIComponent(sessionId)}/note`, payload),
  );

export const advanceStage = (
  sessionId: string,
  payload: { current_stage: string; selected_option: string; action: "avanzar" },
) =>
  request<{ ok: boolean; previous_stage: string; selected_option: string; next_stage: string; stage_actual: string }>(
    () => apiClient.post(`${API}/api/panel/thread-stages/${encodeURIComponent(sessionId)}/advance`, payload),
  );

export const executeStageAction = (
  sessionId: string,
  payload: { current_stage: string; action: "archivar" | "cerrar"; nota?: string },
) =>
  request<{ ok: boolean }>(() =>
    apiClient.post(`${API}/api/panel/thread-stages/${encodeURIComponent(sessionId)}/actions`, payload),
  );

export const unarchiveStage = (sessionId: string) =>
  request<{ ok: boolean }>(() =>
    apiClient.patch(`${API}/api/panel/thread-stages/${encodeURIComponent(sessionId)}/unarchive`),
  );
