/**
 * Header estático exigido por el backend en mutaciones autenticadas por
 * cookie (ver PANEL_CSRF_HEADER en api-backend-nest/src/auth/panel-auth-cookie.ts).
 * La cookie ya es SameSite=Lax; este header es una segunda barrera barata.
 */
export const CSRF_HEADER_NAME = "X-Agora-Client";
export const CSRF_HEADER_VALUE = "panel";

export function isMutatingMethod(method: string | undefined): boolean {
  if (!method) return false;
  return ["POST", "PUT", "PATCH", "DELETE"].includes(method.toUpperCase());
}
