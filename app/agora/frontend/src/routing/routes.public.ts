import type { RouteDefinition } from "./types";

/**
 * Rutas públicas — no requieren sesión (login, QR de vinculación, reset de
 * password, setup de 2FA). Sin nav (todas `slot: "hidden"`).
 */
export const PUBLIC_ROUTES: RouteDefinition[] = [
  {
    path: "/login",
    scope: "public",
    access: { feature: null, permission: null, permissionLogic: "OR", redirectTo: null },
    nav: { slot: "hidden", icon: null, label: null },
    layout: { immersive: false },
    legacy: false,
    redirectTarget: null,
  },
  {
    path: "/escaneo-qr",
    scope: "public",
    access: { feature: null, permission: null, permissionLogic: "OR", redirectTo: null },
    nav: { slot: "hidden", icon: null, label: null },
    layout: { immersive: false },
    legacy: false,
    redirectTarget: null,
  },
  {
    path: "/reset-password",
    scope: "public",
    access: { feature: null, permission: null, permissionLogic: "OR", redirectTo: null },
    nav: { slot: "hidden", icon: null, label: null },
    layout: { immersive: false },
    legacy: false,
    redirectTarget: null,
  },
  {
    path: "/setup-2fa",
    scope: "public",
    access: { feature: null, permission: null, permissionLogic: "OR", redirectTo: null },
    nav: { slot: "hidden", icon: null, label: null },
    layout: { immersive: false },
    legacy: false,
    redirectTarget: null,
  },
];
