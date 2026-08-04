import type { UserFeatures } from "@/services/profileService";
import type { PermissionLogic, RouteAccess } from "@/routing/types";

export interface AccessUserShape {
  features?: UserFeatures | null;
  permisos?: string[] | null;
  rol?: string | null;
}

export type AccessUser = AccessUserShape | null | undefined;

export type AccessAction =
  | "controlAgents"
  | "manageThreadAssignments";

function normalizePermission(permission: string): string {
  return permission.trim().toLowerCase();
}

function normalizeRole(role: string | null | undefined): string {
  return String(role ?? "").trim().toLowerCase();
}

export function hasRole(user: AccessUser, role: string | string[]): boolean {
  const roles = Array.isArray(role) ? role : [role];
  const current = normalizeRole(user?.rol);
  return roles.some((item) => normalizeRole(item) === current);
}

export function hasAdminRole(user: AccessUser): boolean {
  return hasRole(user, ["admin", "superadmin"]);
}

export function hasFeature<K extends keyof UserFeatures>(user: AccessUser, feature: K | null | undefined): boolean {
  if (!feature) return true;
  return !!user?.features?.[feature];
}

export function hasPermission(
  user: AccessUser,
  permission: string | string[] | null | undefined,
  logic: PermissionLogic = "OR",
): boolean {
  if (!permission) return true;
  const required = Array.isArray(permission) ? permission : [permission];
  const owned = new Set((user?.permisos ?? []).map(normalizePermission));
  return logic === "AND"
    ? required.every((item) => owned.has(normalizePermission(item)))
    : required.some((item) => owned.has(normalizePermission(item)));
}

export function canAccessRoute(user: AccessUser, access: RouteAccess): boolean {
  return (
    hasFeature(user, access.feature) &&
    hasPermission(user, access.permission, access.permissionLogic)
  );
}

export function canPerform(user: AccessUser, action: AccessAction): boolean {
  switch (action) {
    case "controlAgents":
      return hasPermission(user, "metricas_supervision");
    case "manageThreadAssignments":
      return hasPermission(user, "supervision_threads");
  }
}
