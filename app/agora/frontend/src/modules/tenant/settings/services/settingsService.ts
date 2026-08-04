import apiClient from "@/lib/apiClient";
import type {
  TransitionRule,
  SignalScoringRule,
  ThreadAssignmentSettings,
} from "../types/settings";

import { env } from "@/lib/env";
const BASE = env.apiUrl;

export const obtenerTransitionRules = async (): Promise<TransitionRule[]> => {
  const res = await apiClient.get(`${BASE}/api/panel/settings/transition-rules`);
  return res.data;
};

export const actualizarTransitionThreshold = async (id: string, score_threshold: number): Promise<TransitionRule> => {
  const res = await apiClient.patch(`${BASE}/api/panel/settings/transition-rules/${id}`, { score_threshold });
  return res.data;
};

export const obtenerSignalScoringRules = async (): Promise<SignalScoringRule[]> => {
  const res = await apiClient.get(`${BASE}/api/panel/settings/signal-scoring-rules`);
  return res.data;
};

export const actualizarSignalDelta = async (id: string, delta: number): Promise<SignalScoringRule> => {
  const res = await apiClient.patch(`${BASE}/api/panel/settings/signal-scoring-rules/${id}`, { delta });
  return res.data;
};

export const obtenerThreadAssignmentSettings = async (): Promise<ThreadAssignmentSettings> => {
  const res = await apiClient.get(`${BASE}/api/panel/settings/thread-assignment`);
  return res.data;
};

export const actualizarThreadAssignmentSettings = async (
  payload: Partial<ThreadAssignmentSettings>,
): Promise<ThreadAssignmentSettings> => {
  const res = await apiClient.patch(`${BASE}/api/panel/settings/thread-assignment`, payload);
  return res.data;
};
