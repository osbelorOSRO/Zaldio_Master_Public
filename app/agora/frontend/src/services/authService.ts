import apiClient, { getErrorMessage, isNetworkError } from "@/lib/apiClient";
import { env } from "@/lib/env";

const BASE_URL = `${env.apiUrl}/api/auth`;

async function post(path: string, body: object) {
  try {
    const response = await apiClient.post(`${BASE_URL}${path}`, body);
    return response.data;
  } catch (error) {
    if (isNetworkError(error)) {
      throw new Error("No se pudo conectar al servidor. Verifica tu conexión.");
    }
    throw new Error(getErrorMessage(error, "Error en la solicitud"));
  }
}

export async function login(username: string, password: string, token_2fa?: string) {
  return post(`/login`, { username, password, token_2fa });
}

export async function registrarUsuario(username: string, invitationToken: string, password: string, confirmarPassword: string) {
  return post(`/registrar-usuario`, { username, invitationToken, password, confirmarPassword });
}

export async function resetPassword(username: string, resetToken: string, newPassword: string, confirmarPassword: string) {
  return post(`/reset-password`, { username, resetToken, newPassword, confirmarPassword });
}

export async function setup2FAInit(username: string, password: string, bypassToken: string): Promise<{ otpauth_url: string }> {
  return post(`/setup-2fa/init`, { username, password, bypassToken });
}

export async function setup2FAConfirmar(username: string, bypassToken: string, totpCode: string) {
  return post(`/setup-2fa/confirmar`, { username, bypassToken, totpCode });
}
