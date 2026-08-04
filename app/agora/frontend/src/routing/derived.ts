import type { LucideIcon } from "lucide-react";
import { canAccessRoute, hasFeature, hasPermission } from "@/auth/access";
import { ROUTES } from "./registry";
import { SETTINGS_GROUP_ICONS } from "./routes.tenant-settings";
import { paths } from "./paths";
import type { NavItem, NavUserContext, RouteDefinition } from "./types";

/**
 * Getters derivados del registro central.
 *
 * Todo se calcula desde ROUTES — sin arreglos de paths hardcodeados. El orden
 * del arreglo en registry.ts es la fuente del orden de navegación.
 */

/**
 * Overrides de visibilidad de navegación: casos donde la visibilidad histórica
 * del sidebar NO coincide con el guard de la ruta (route.access). Se preservan
 * para no cambiar comportamiento observable.
 *
 * HALLAZGO Fase C — /tenant/settings/assignment: el sidebar lo muestra con
 * (features.settings || permiso configuracion_comercial), mientras que su route.access
 * se gobierna por permiso de assignment.
 * Divergencia preexistente registry-vs-sidebar; aquí se conserva la visibilidad
 * del sidebar. Reconciliar guard y sidebar es una decisión futura del producto.
 */
const NAV_VISIBILITY_OVERRIDES: Record<string, (ctx: NavUserContext) => boolean> = {
  [paths.settingsAssignment]: (ctx) =>
    hasFeature(ctx, "settings") || hasPermission(ctx, "configuracion_comercial"),
};

/** ¿El usuario ve este item de nav? Evalúa override, si no, route.access. */
function isNavVisible(route: RouteDefinition, ctx?: NavUserContext): boolean {
  if (!ctx) return true; // sin contexto => sin filtrado (uso master/no autenticado)
  const override = NAV_VISIBILITY_OVERRIDES[route.path];
  if (override) return override(ctx);

  return canAccessRoute(ctx, route.access);
}

function toNavItem(route: RouteDefinition): NavItem {
  // Los slots de navegación siempre tienen icon+label no nulos en el registro.
  return { to: route.path, icon: route.nav.icon!, label: route.nav.label! };
}

/** Recorre ROUTES una sola vez, filtrando y transformando a NavItem en el mismo paso. */
function collectNavItems(
  predicate: (r: RouteDefinition) => boolean,
  ctx?: NavUserContext,
): NavItem[] {
  const items: NavItem[] = [];
  for (const route of ROUTES) {
    if (predicate(route) && isNavVisible(route, ctx)) {
      items.push(toNavItem(route));
    }
  }
  return items;
}

/** Items del sidebar principal tenant (orden de registro). */
export function getTenantNavItems(ctx?: NavUserContext): NavItem[] {
  return collectNavItems((r) => r.scope === "tenant" && !r.legacy && r.nav.slot === "main", ctx);
}

/** Items del submenú de configuración tenant (orden de registro, sin agrupar). */
export function getTenantSettingsItems(ctx?: NavUserContext): NavItem[] {
  return collectNavItems(
    (r) => r.scope === "tenant" && !r.legacy && r.nav.slot === "settings",
    ctx,
  );
}

/** Subgrupo visual dentro de un acordeón de settings (label null = lista plana, sin divisor). */
export interface SettingsNavSubgroup {
  label: string | null;
  items: NavItem[];
}

/** Acordeón raíz del submenú de settings tenant. */
export interface SettingsNavGroup {
  label: string;
  icon: LucideIcon;
  subgroups: SettingsNavSubgroup[];
}

/** Árbol completo del submenú de settings tenant: acordeones + items de raíz sin agrupar. */
export interface SettingsNavTree {
  groups: SettingsNavGroup[];
  rootItems: NavItem[];
}

/**
 * Árbol agrupado del submenú de configuración tenant, para sidebars que
 * necesitan acordeones colapsables en vez de una lista plana larga.
 *
 * El orden de grupos/subgrupos/items sigue el orden de aparición en ROUTES
 * (mismo invariante que el resto de los getters derivados) — no se reordena
 * por nombre ni alfabéticamente.
 */
export function getTenantSettingsNav(ctx?: NavUserContext): SettingsNavTree {
  const visible = ROUTES.filter(
    (r) => r.scope === "tenant" && !r.legacy && r.nav.slot === "settings" && isNavVisible(r, ctx),
  );

  const rootItems: NavItem[] = [];
  const groups: SettingsNavGroup[] = [];
  const groupByLabel = new Map<string, SettingsNavGroup>();
  const subgroupByKey = new Map<string, SettingsNavSubgroup>();

  for (const route of visible) {
    const groupLabel = route.nav.group;
    if (!groupLabel) {
      rootItems.push(toNavItem(route));
      continue;
    }

    let group = groupByLabel.get(groupLabel);
    if (!group) {
      group = { label: groupLabel, icon: SETTINGS_GROUP_ICONS[groupLabel], subgroups: [] };
      groupByLabel.set(groupLabel, group);
      groups.push(group);
    }

    const subLabel = route.nav.subgroup ?? null;
    const subKey = `${groupLabel}::${subLabel ?? "_flat"}`;
    let subgroup = subgroupByKey.get(subKey);
    if (!subgroup) {
      subgroup = { label: subLabel, items: [] };
      subgroupByKey.set(subKey, subgroup);
      group.subgroups.push(subgroup);
    }
    subgroup.items.push(toNavItem(route));
  }

  return { groups, rootItems };
}

/** Items del sidebar principal master (orden de registro). */
export function getMasterNavItems(ctx?: NavUserContext): NavItem[] {
  return collectNavItems((r) => r.scope === "master" && !r.legacy && r.nav.slot === "main", ctx);
}

/** Items del submenú de configuración master (orden de registro). */
export function getMasterSettingsItems(ctx?: NavUserContext): NavItem[] {
  return collectNavItems(
    (r) => r.scope === "master" && !r.legacy && r.nav.slot === "settings",
    ctx,
  );
}

/**
 * Items del BottomNav tenant, en su orden histórico propio.
 *
 * HALLAZGO Fase C — el orden difiere del sidebar: aquí Threads precede a
 * Contacts (en el sidebar es al revés). Se preserva el orden observable.
 * Incluye el enlace Settings (/tenant/settings, slot hidden con icon/label) y
 * Profile fijo al final (/perfil). Cada item se filtra por isNavVisible salvo
 * los de access null (home, perfil) que siempre se muestran.
 */
const TENANT_BOTTOM_NAV_ORDER = [
  paths.home,
  paths.metaInbox,
  paths.agenda,
  paths.settings,
  paths.profile,
];

/** Busca cada path del orden fijo en ROUTES y arma los NavItem visibles, en una sola pasada por orden. */
function collectBottomNavItems(order: string[], ctx?: NavUserContext): NavItem[] {
  const items: NavItem[] = [];
  for (const path of order) {
    const route = ROUTES.find((r) => r.path === path);
    if (route && isNavVisible(route, ctx)) {
      items.push(toNavItem(route));
    }
  }
  return items;
}

export function getTenantBottomNavItems(ctx?: NavUserContext): NavItem[] {
  return collectBottomNavItems(TENANT_BOTTOM_NAV_ORDER, ctx);
}

/**
 * Items del BottomNav master: solo Home, Settings y Perfil.
 *
 * Settings (/master/settings) es el contenedor que agrupa Tenants, Usuarios,
 * Superadmins y Bot (MasterAjustesPage) — mismo patrón que /tenant/settings
 * en el bottom nav tenant. Incluye /master/perfil porque el cierre de sesión
 * vive únicamente en ProfilePage.
 */
const MASTER_BOTTOM_NAV_ORDER = [paths.masterHome, paths.masterSettings, paths.masterProfile];

export function getMasterBottomNavItems(ctx?: NavUserContext): NavItem[] {
  return collectBottomNavItems(MASTER_BOTTOM_NAV_ORDER, ctx);
}

/**
 * ¿El pathname corresponde a una vista inmersiva?
 *
 * Reproduce BaseLayout startsWith("/tenant/threads") y MasterLayout
 * startsWith("/master/settings/tenants"). Los paths inmersivos más largos
 * (p.ej. "/tenant/settings/supervision") son redundantes pero inofensivos.
 */
export function isImmersivePath(pathname: string): boolean {
  return ROUTES.some((r) => r.layout.immersive && pathname.startsWith(r.path));
}

/**
 * Prefijos de una sección (tenant o master) derivados de ROUTES como la UNIÓN de:
 *   (a) paths de rutas no-legacy con slot "settings", y
 *   (b) paths de rutas no-legacy con slot "hidden" que sean ancestros estrictos
 *       de al menos un path "settings" (captura el contenedor, p.ej.
 *       "/tenant/settings", sin capturar rutas main como "/tenant/threads").
 *
 * Nota: los stubs de redirección legacy (p.ej. "/stage-templates") se excluyen
 * intencionalmente porque redirigen al instante y nunca son un pathname de
 * reposo; esto cubre todos los estados alcanzables del antiguo SETTINGS_PATHS.
 */
function computeSettingsPrefixes(scope: RouteDefinition["scope"]): string[] {
  const settingsPaths: string[] = [];
  for (const r of ROUTES) {
    if (r.scope === scope && !r.legacy && r.nav.slot === "settings") settingsPaths.push(r.path);
  }

  const ancestorPaths: string[] = [];
  for (const r of ROUTES) {
    if (r.scope !== scope || r.legacy || r.nav.slot !== "hidden") continue;
    const isAncestor = settingsPaths.some(
      (settingsPath) => settingsPath === r.path || settingsPath.startsWith(r.path + "/"),
    );
    if (isAncestor) ancestorPaths.push(r.path);
  }

  return [...settingsPaths, ...ancestorPaths];
}

/** ¿El pathname pertenece a la sección de configuración tenant? */
export function isSettingsPath(pathname: string): boolean {
  return computeSettingsPrefixes("tenant").some((prefix) => pathname.startsWith(prefix));
}

/**
 * ¿El pathname pertenece al grupo Settings de master?
 *
 * Igual que isSettingsPath (tenant): incluye los paths "settings" y sus
 * ancestros "hidden" (p.ej. /master/settings, contenedor del BottomNav).
 */
export function isMasterSettingsPath(pathname: string): boolean {
  return computeSettingsPrefixes("master").some((prefix) => pathname.startsWith(prefix));
}

/** Pares { path, redirectTarget } de todas las rutas legacy con destino. */
export function getLegacyRedirects(): Array<{ path: string; redirectTarget: string }> {
  const redirects: Array<{ path: string; redirectTarget: string }> = [];
  for (const r of ROUTES) {
    if (r.legacy && r.redirectTarget !== null) {
      redirects.push({ path: r.path, redirectTarget: r.redirectTarget });
    }
  }
  return redirects;
}
