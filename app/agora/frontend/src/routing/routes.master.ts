import { Home, Settings, Building2, Users, ShieldCheck, Wrench, UserCircle } from "lucide-react";
import type { RouteDefinition } from "./types";

/**
 * Rutas del panel master (admin de tenants). El campo `access.redirectTo`
 * apunta a "/login" porque el layout master requiere superadmin + scope
 * master y redirige ahí si el acceso es denegado.
 */
export const MASTER_ROUTES: RouteDefinition[] = [
  {
    path: "/master/home",
    scope: "master",
    access: { feature: "superadmin", permission: null, permissionLogic: "OR", redirectTo: "/login" },
    nav: { slot: "main", icon: Home, label: "Home" },
    layout: { immersive: false },
    legacy: false,
    redirectTarget: null,
  },
  {
    // Contenedor de Ajustes para el BottomNav mobile (paridad con /tenant/settings).
    path: "/master/settings",
    scope: "master",
    access: { feature: "superadmin", permission: null, permissionLogic: "OR", redirectTo: "/login" },
    nav: { slot: "hidden", icon: Settings, label: "Settings" },
    layout: { immersive: false },
    legacy: false,
    redirectTarget: null,
  },
  {
    // MasterLayout usa pathname.startsWith("/master/tenants")
    path: "/master/settings/tenants",
    scope: "master",
    access: { feature: "superadmin", permission: null, permissionLogic: "OR", redirectTo: "/login" },
    nav: { slot: "settings", icon: Building2, label: "Tenants" },
    layout: { immersive: true },
    legacy: false,
    redirectTarget: null,
  },
  {
    path: "/master/settings/users",
    scope: "master",
    access: { feature: "superadmin", permission: null, permissionLogic: "OR", redirectTo: "/login" },
    nav: { slot: "settings", icon: Users, label: "Usuarios" },
    layout: { immersive: false },
    legacy: false,
    redirectTarget: null,
  },
  {
    path: "/master/settings/master-users",
    scope: "master",
    access: { feature: "superadmin", permission: null, permissionLogic: "OR", redirectTo: "/login" },
    nav: { slot: "settings", icon: ShieldCheck, label: "Superadmins" },
    layout: { immersive: false },
    legacy: false,
    redirectTarget: null,
  },
  {
    path: "/master/settings/bot",
    scope: "master",
    access: { feature: "superadmin", permission: null, permissionLogic: "OR", redirectTo: "/login" },
    nav: { slot: "settings", icon: Wrench, label: "Bot" },
    layout: { immersive: false },
    legacy: false,
    redirectTarget: null,
  },
  {
    // Perfil sigue disponible en sidebar/bottom nav master, renderizado separado como tenant.
    path: "/master/profile",
    scope: "master",
    access: { feature: "superadmin", permission: null, permissionLogic: "OR", redirectTo: "/login" },
    nav: { slot: "main", icon: UserCircle, label: "Perfil" },
    layout: { immersive: false },
    legacy: false,
    redirectTarget: null,
  },
  {
    // startsWith("/master/tenants") => immersive
    path: "/master/settings/tenants/:id/usuarios",
    scope: "master",
    access: { feature: "superadmin", permission: null, permissionLogic: "OR", redirectTo: "/login" },
    nav: { slot: "hidden", icon: null, label: null },
    layout: { immersive: true },
    legacy: false,
    redirectTarget: null,
  },
];
