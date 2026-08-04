import axios from "axios";
import { CSRF_HEADER_NAME, CSRF_HEADER_VALUE, isMutatingMethod } from "./csrf";

/**
 * Unwrapea el envelope { data, message, statusCode } del TransformInterceptor
 * de NestJS. Si la respuesta ya es el dato directo, la devuelve tal cual.
 * Compatible con backend con o sin TransformInterceptor.
 */
export function unwrapEnvelope<T>(json: unknown): T {
  if (
    json !== null &&
    typeof json === "object" &&
    !Array.isArray(json) &&
    "data" in (json as object) &&
    "statusCode" in (json as object)
  ) {
    return (json as { data: T }).data;
  }
  return json as T;
}

/**
 * Extrae el `message` del envelope de error de NestJS (`{ message, statusCode }`,
 * ver core/HttpExceptionFilter) cuando el backend lo entrega; si no, usa
 * `fallback`. Uso: `throw new Error(getErrorMessage(error, "..."))` en el
 * catch de una llamada a `apiClient`.
 */
export function getErrorMessage(error: unknown, fallback: string): string {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as { message?: string } | undefined;
    if (typeof data?.message === "string") return data.message;
  }
  return fallback;
}

/** True cuando el error es de red (sin respuesta del servidor): timeout, DNS, CORS, backend caído. */
export function isNetworkError(error: unknown): boolean {
  return axios.isAxiosError(error) && !error.response;
}

/** Status HTTP de la respuesta fallida, si el error viene de una request de apiClient. */
export function getErrorStatus(error: unknown): number | undefined {
  return axios.isAxiosError(error) ? error.response?.status : undefined;
}

/**
 * Instancia axios con interceptor que unwrapea el envelope automáticamente.
 */
const apiClient = axios.create({ withCredentials: true });

apiClient.interceptors.request.use((config) => {
  if (isMutatingMethod(config.method)) {
    config.headers.set(CSRF_HEADER_NAME, CSRF_HEADER_VALUE);
  }
  return config;
});

apiClient.interceptors.response.use((response) => {
  const body = response.data;
  if (
    body !== null &&
    typeof body === "object" &&
    !Array.isArray(body) &&
    "data" in body &&
    "statusCode" in body
  ) {
    response.data = body.data;
  }
  return response;
});

export default apiClient;
