import { Home, ContactRound, MessagesSquare } from "lucide-react";
import type { RouteDefinition } from "./types";

/**
 * Rutas tenant de navegación principal (sidebar + bottom nav, slot "main").
 */
export const TENANT_MAIN_ROUTES: RouteDefinition[] = [
  {
    path: "/tenant/home",
    scope: "tenant",
    access: { feature: null, permission: null, permissionLogic: "OR", redirectTo: null },
    nav: { slot: "main", icon: Home, label: "Home" },
    layout: { immersive: false },
    legacy: false,
    redirectTarget: null,
  },
  {
    path: "/tenant/contacts",
    scope: "tenant",
    access: { feature: "conversations", permission: null, permissionLogic: "OR", redirectTo: null },
    nav: { slot: "main", icon: ContactRound, label: "Contacts" },
    layout: { immersive: false },
    legacy: false,
    redirectTarget: null,
  },
  {
    path: "/tenant/threads",
    scope: "tenant",
    access: { feature: "conversations", permission: null, permissionLogic: "OR", redirectTo: null },
    nav: { slot: "main", icon: MessagesSquare, label: "Threads" },
    layout: { immersive: true },
    legacy: false,
    redirectTarget: null,
  },
];
