import { CSRF_HEADER_NAME, CSRF_HEADER_VALUE, isMutatingMethod } from "./csrf";

/**
 * Wrapper de fetch que manda la cookie de sesión httpOnly (`credentials:
 * 'include'`) en vez de un header Authorization armado a mano, y agrega el
 * header CSRF en mutaciones. Firma idéntica a fetch para que cada call site
 * cambie solo el import.
 */
export function fetchJson(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  if (isMutatingMethod(init.method)) {
    headers.set(CSRF_HEADER_NAME, CSRF_HEADER_VALUE);
  }

  return fetch(input, {
    ...init,
    credentials: "include",
    headers,
  });
}
