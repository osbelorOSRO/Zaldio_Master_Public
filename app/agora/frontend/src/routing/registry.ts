import type { RouteDefinition } from "./types";
import { PUBLIC_ROUTES } from "./routes.public";
import { TENANT_MAIN_ROUTES } from "./routes.tenant-main";
import { TENANT_SETTINGS_ROUTES } from "./routes.tenant-settings";
import { MASTER_ROUTES } from "./routes.master";
import { LEGACY_ROUTES } from "./routes.legacy";

/**
 * Registro central de rutas — fuente de verdad única.
 *
 * `ROUTES` es solo el agregador; cada archivo `routes.*.ts` declara sus
 * rutas por responsabilidad (ver ARCHITECTURE.md, Area 1):
 * - routes.public.ts           — rutas sin sesión
 * - routes.tenant-main.ts      — sidebar/bottom nav principal tenant
 * - routes.tenant-settings.ts  — submenú de configuración tenant + su chrome hidden
 * - routes.master.ts           — panel master
 * - routes.legacy.ts           — stubs de redirección de paths viejos (todas las áreas)
 *
 * El campo `scope` codifica el guard de appScope a nivel de layout:
 * - El layout tenant redirige el acceso denegado a "/master/home".
 * - El layout master requiere superadmin + scope master y redirige a "/login".
 *
 * Las rutas internas tenant usan el redirect por defecto de ProtectedRoute
 * ("/home"), por eso su `redirectTo` es null.
 *
 * El ORDEN es load-bearing solo para las rutas no-legacy: los getters
 * derivados (derived.ts) reproducen el orden de los sidebars a partir del
 * orden relativo de las rutas `main`/`settings` no-legacy. Las rutas legacy
 * siempre se excluyen antes de aplicar orden (ver derived.ts), así que
 * `LEGACY_ROUTES` puede vivir en cualquier posición del agregado.
 */
export const ROUTES: RouteDefinition[] = [
  ...PUBLIC_ROUTES,
  ...TENANT_MAIN_ROUTES,
  ...TENANT_SETTINGS_ROUTES,
  ...MASTER_ROUTES,
  ...LEGACY_ROUTES,
] satisfies RouteDefinition[];
