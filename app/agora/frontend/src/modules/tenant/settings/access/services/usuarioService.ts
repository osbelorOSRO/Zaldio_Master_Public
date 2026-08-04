import apiClient from "@/lib/apiClient";
import type { Usuario, UsuarioPhoneAccess } from "../types/usuario";
import { env } from "@/lib/env";

const API_URL = env.apiUrl;

export const obtenerUsuarios = async (): Promise<Usuario[]> => {
  const response = await apiClient.get(`${API_URL}/api/auth/usuarios`);
  return response.data;
};

export const actualizarUsuario = async (id: number, datos: Partial<Usuario>): Promise<Usuario> => {
  const response = await apiClient.patch(`${API_URL}/api/auth/usuarios/${id}`, datos);
  return response.data;
};

export const adminResetPassword = async (id: number): Promise<{ resetToken: string; expiresAt: string }> => {
  const response = await apiClient.post(`${API_URL}/api/auth/usuarios/${id}/reset-password`, {});
  return response.data;
};

export const adminReset2FA = async (id: number): Promise<{ bypassToken: string; expiresAt: string }> => {
  const response = await apiClient.post(`${API_URL}/api/auth/usuarios/${id}/reset-2fa`, {});
  return response.data;
};

export const desbloquearUsuario = async (id: number): Promise<void> => {
  await apiClient.post(`${API_URL}/api/auth/usuarios/${id}/desbloquear`, {});
};

export const regenerarInvitacion = async (id: number): Promise<{ invitationToken: string; expiresAt: string }> => {
  const response = await apiClient.post(`${API_URL}/api/auth/usuarios/${id}/regenerar-invitacion`, {});
  return response.data;
};

export const cancelarPreregistro = async (id: number): Promise<void> => {
  await apiClient.delete(`${API_URL}/api/auth/usuarios/${id}/preregistro`);
};

export const obtenerPhoneAccessUsuario = async (
  id: number,
): Promise<{ items: UsuarioPhoneAccess[]; total: number }> => {
  const response = await apiClient.get(`${API_URL}/api/auth/usuarios/${id}/phone-access`);
  return response.data;
};

export const actualizarPhoneAccessUsuario = async (
  id: number,
  items: UsuarioPhoneAccess[],
): Promise<{ items: UsuarioPhoneAccess[]; total: number }> => {
  const response = await apiClient.put(
    `${API_URL}/api/auth/usuarios/${id}/phone-access`,
    { items },
  );
  return response.data;
};
