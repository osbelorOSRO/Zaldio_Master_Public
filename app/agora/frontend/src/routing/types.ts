import type { LucideIcon } from "lucide-react";
import type { UserFeatures } from "@/services/profileService";

/**
 * Capa de routing — fuente de verdad única.
 *
 * Toda la información de una ruta (path, scope, acceso, navegación, layout)
 * vive en `registry.ts` como datos tipados. App.tsx, sidebars, bottom navs y
 * layouts son consumidores de este registro, no productores.
 */

/** Scope de acceso de una ruta. Determina qué panel la sirve y qué JWT la ve. */
export type RouteScope = "public" | "tenant" | "master";

/**
 * Slot de navegación: dónde aparece la ruta en la UI de navegación.
 * - `main`     → sidebar principal + bottom nav
 * - `settings` → submenú desplegable de configuración (solo tenant)
 * - `hidden`   → no aparece en navegación (accesible solo por URL/enlace directo)
 */
export type NavSlot = "main" | "settings" | "hidden";

/** Semántica de evaluación cuando `permission` es un arreglo. */
export type PermissionLogic = "AND" | "OR";

/** Requisitos de acceso de una ruta, leídos por ProtectedRoute. */
export interface RouteAccess {
  /** Feature requerida del JWT (`user.features[feature]`). */
  feature: keyof UserFeatures | null;
  /** Permiso(s) requerido(s) del JWT (`user.permisos`). */
  permission: string | string[] | null;
  /** Cómo evaluar `permission` cuando es arreglo. Por defecto OR. */
  permissionLogic: PermissionLogic;
  /** A dónde redirigir si el acceso es denegado. */
  redirectTo: string | null;
}

/**
 * Acordeón raíz del submenú de configuración tenant (settings). Un item de
 * slot "settings" sin `group` aparece como link plano de nivel raíz (p.ej.
 * Supervision), no dentro de un acordeón.
 */
export type SettingsGroupLabel = "Sales & Marketing" | "Integrations" | "Admin";

/**
 * Encabezado de subgrupo dentro de un `group` — separador visual sutil
 * (uppercase, gris, sin link propio). Solo aplica dentro de "Sales & Marketing";
 * los demás grupos son listas planas.
 */
export type SettingsSubgroupLabel = "Analytics" | "Sales Ops" | "Sales Settings";

/** Metadata visual de la ruta en navegación. */
export interface RouteNav {
  slot: NavSlot;
  icon: LucideIcon | null;
  label: string | null;
  /** Acordeón raíz del submenú de settings (tenant). Ausente = item de nivel raíz sin agrupar. */
  group?: SettingsGroupLabel;
  /** Encabezado de subgrupo dentro de `group` (ver SettingsSubgroupLabel). */
  subgroup?: SettingsSubgroupLabel;
}

/** Flags de comportamiento de layout. */
export interface RouteLayout {
  /** Activa el modo inmersivo en mobile (oculta chrome del layout). */
  immersive: boolean;
}

/**
 * Definición completa de una ruta del sistema.
 *
 * Las rutas legacy (renombradas en el pasado) se marcan con `legacy: true` y
 * `redirectTarget`, y se aíslan del sistema activo de navegación.
 */
export interface RouteDefinition {
  /** Path de React Router (puede incluir params, p.ej. `/master/tenants/:id/usuarios`). */
  path: string;
  scope: RouteScope;
  access: RouteAccess;
  nav: RouteNav;
  layout: RouteLayout;
  /** Si es una ruta de redirección legacy. */
  legacy: boolean;
  /** Destino de la redirección cuando `legacy: true`. */
  redirectTarget: string | null;
}

/** Contexto de usuario para filtrar items de navegación por feature/permiso. */
export interface NavUserContext {
  features?: UserFeatures | null;
  permisos?: string[] | null;
}

/** Item de navegación listo para render (derivado del registro). */
export interface NavItem {
  to: string;
  icon: LucideIcon;
  label: string;
}
