import apiClient from "@/lib/apiClient";
import type { Permiso } from "../types/permiso";
import { env } from "@/lib/env";

const API_URL = `${env.apiUrl}/api`;

export const obtenerPermisos = async (): Promise<Permiso[]> => {
  const res = await apiClient.get(`${API_URL}/permisos`);
  return res.data;
};
