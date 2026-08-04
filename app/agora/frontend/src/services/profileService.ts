import apiClient, { getErrorMessage } from "@/lib/apiClient";
import { env } from "@/lib/env";

const BASE_URL = `${env.apiUrl}/api/auth`;
const API_URL = env.apiUrl;

export interface UserFeatures {
  conversations: boolean;
  reports: boolean;
  settings: boolean;
  botView: boolean;
  botControl: boolean;
  scheduleControl: boolean;
  salesManagement: boolean;
  socialPostings: boolean;
  controlEtapas: boolean;
  superadmin: boolean;
}

export interface MeProfile {
  id: number;
  username: string;
  nombre: string | null;
  apellido: string | null;
  email: string | null;
  telefono: string | null;
  rol: string | null;
  permisos: string[];
  features: UserFeatures;
}

export async function getMe(): Promise<MeProfile> {
  try {
    const response = await apiClient.get<MeProfile>(`${BASE_URL}/me`);
    return response.data;
  } catch (error) {
    throw new Error(getErrorMessage(error, "No se pudo cargar el perfil"));
  }
}

export async function updateMe(
  data: { nombre?: string; apellido?: string; email?: string; telefono?: string },
): Promise<MeProfile> {
  try {
    const response = await apiClient.patch<MeProfile>(`${API_URL}/api/panel/profile/me`, data);
    return response.data;
  } catch (error) {
    throw new Error(getErrorMessage(error, "No se pudo actualizar el perfil"));
  }
}

export async function getPhotoUrl(): Promise<string | null> {
  try {
    const response = await apiClient.get<{ photoUrl: string | null }>(`${API_URL}/api/panel/profile/photo`);
    return response.data?.photoUrl ?? null;
  } catch {
    return null;
  }
}

export async function uploadPhoto(file: File): Promise<string> {
  const formData = new FormData();
  formData.append("photo", file);
  let photoUrl: string | undefined;
  try {
    const response = await apiClient.post<{ photoUrl?: string }>(`${API_URL}/api/panel/profile/photo`, formData);
    photoUrl = response.data?.photoUrl;
  } catch (error) {
    throw new Error(getErrorMessage(error, "Error al subir la foto"));
  }
  if (!photoUrl) throw new Error("La API no devolvió la URL de la foto");
  return photoUrl;
}

export async function removePhoto(): Promise<void> {
  try {
    await apiClient.delete(`${API_URL}/api/panel/profile/photo`);
  } catch {
    // best-effort: el fetch original tampoco verificaba res.ok aquí.
  }
}

export async function changeMyPassword(currentPassword: string, newPassword: string, confirmarPassword: string) {
  try {
    return await apiClient.post(`${API_URL}/api/panel/profile/change-password`, {
      currentPassword,
      newPassword,
      confirmarPassword,
    });
  } catch (error) {
    throw new Error(getErrorMessage(error, "No se pudo cambiar la contraseña"));
  }
}

export async function initMy2faReconfigure(currentPassword: string): Promise<{ otpauth_url: string }> {
  try {
    const response = await apiClient.post<{ otpauth_url: string }>(
      `${API_URL}/api/panel/profile/2fa/reconfigure/init`,
      { currentPassword },
    );
    return response.data;
  } catch (error) {
    throw new Error(getErrorMessage(error, "No se pudo iniciar la reconfiguración 2FA"));
  }
}

export async function confirmMy2faReconfigure(totpCode: string) {
  try {
    return await apiClient.post(`${API_URL}/api/panel/profile/2fa/reconfigure/confirm`, {
      totpCode,
    });
  } catch (error) {
    throw new Error(getErrorMessage(error, "No se pudo confirmar la reconfiguración 2FA"));
  }
}

export async function logoutSession(): Promise<void> {
  try {
    await apiClient.delete(`${BASE_URL}/logout`);
  } catch {
    // best-effort: el logout no debe bloquear al usuario si el request falla.
  }
}
