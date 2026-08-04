import { generatePath } from "react-router-dom";

/**
 * API interna para navegación programática.
 *
 * El registro (`registry.ts`) sigue siendo la fuente de verdad de rutas
 * renderizables. Este módulo centraliza los destinos usados desde componentes
 * para evitar construir URLs a mano con strings dispersos.
 *
 * Esquema de URLs: scope / grupo / función (espeja la estructura de carpetas).
 */
export const paths = {
  // ── Public (sin prefijo de scope) ──
  login: "/login",
  escaneoQr: "/escaneo-qr",
  resetPassword: "/reset-password",
  setup2fa: "/setup-2fa",

  // ── Tenant principales ──
  home: "/tenant/home",
  agenda: "/tenant/contacts",
  metaInbox: "/tenant/threads",
  profile: "/tenant/profile",

  // ── Tenant settings ──
  settings: "/tenant/settings",
  settingsUsers: "/tenant/settings/users",
  settingsRoles: "/tenant/settings/roles",
  settingsSessions: "/tenant/settings/sessions",
  settingsSales: "/tenant/settings/sales",
  settingsRemunerations: "/tenant/settings/remunerations",
  settingsRemunerationsEmployees: "/tenant/settings/remunerations/employees",
  settingsRemunerationsConfig: "/tenant/settings/remunerations/config",
  settingsLeadCatalog: "/tenant/settings/lead-catalog",
  settingsTransition: "/tenant/settings/transitions",
  settingsSignals: "/tenant/settings/signals",
  settingsAssignment: "/tenant/settings/assignment",
  reports: "/tenant/settings/reports",
  metaAds: "/tenant/settings/ads",
  waControl: "/tenant/settings/bot",
  stages: "/tenant/settings/stages",
  offers: "/tenant/settings/offers",
  integrations: "/tenant/settings/integrations",
  fcaIntegrations: "/tenant/settings/integrations/facebook",
  simplificaControl: "/tenant/settings/integrations/simplifica-control",

  // ── Master ──
  masterHome: "/master/home",
  masterSettings: "/master/settings",
  masterTenants: "/master/settings/tenants",
  masterUsers: "/master/settings/users",
  masterPlatformUsers: "/master/settings/master-users",
  masterWaControl: "/master/settings/bot",
  masterProfile: "/master/profile",
  masterTenantUsers: "/master/settings/tenants/:id/usuarios",
} as const;

export const routeTo = {
  metaInboxBySession: (sessionId: string) =>
    `${paths.metaInbox}?sessionId=${encodeURIComponent(sessionId)}`,
  metaInboxByActor: (actorExternalId: string) =>
    `${paths.metaInbox}?actor=${encodeURIComponent(actorExternalId)}`,
  masterTenantUsers: (id: string) =>
    generatePath(paths.masterTenantUsers, { id }),
};
