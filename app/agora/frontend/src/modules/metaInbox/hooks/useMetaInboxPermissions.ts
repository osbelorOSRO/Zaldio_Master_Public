import { canPerform } from "@/auth/access";
import type { MeProfile } from "@/services/profileService";

/**
 * Deriva los booleanos de permiso que usa el dominio MetaInbox a partir del
 * usuario de sesion usando la capa compartida de acceso.
 */
export function useMetaInboxPermissions(tokenData: MeProfile | null) {
  const canManageAssignments = canPerform(tokenData, "manageThreadAssignments");
  const currentUserId = tokenData?.id ?? null;
  const hasControlAgentes = canPerform(tokenData, "controlAgents");

  return { canManageAssignments, currentUserId, hasControlAgentes };
}
