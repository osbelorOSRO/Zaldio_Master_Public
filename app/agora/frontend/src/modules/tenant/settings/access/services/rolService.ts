import apiClient from "@/lib/apiClient";
import type { Rol } from "../types/rol";
import { env } from "@/lib/env";

const API_URL = `${env.apiUrl}/api/roles`;

export const obtenerRoles = async (): Promise<Rol[]> => {
  const res = await apiClient.get(API_URL);
  return res.data;
};

export const obtenerRolPorId = async (id: number): Promise<Rol> => {
  const res = await apiClient.get(`${API_URL}/${id}`);
  return res.data;
};

export const crearRol = async (
  datos: { nombre: string; permisos: number[] }
): Promise<Rol> => {
  const res = await apiClient.post(API_URL, datos);
  return res.data;
};

export const actualizarRol = async (
  id: number,
  datos: { nombre: string; permisos: number[] }
): Promise<Rol> => {
  const res = await apiClient.put(`${API_URL}/${id}`, datos);
  return res.data;
};
