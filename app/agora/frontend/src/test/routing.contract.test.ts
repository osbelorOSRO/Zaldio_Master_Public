import { describe, expect, it } from "vitest";
import {
  getLegacyRedirects,
  getMasterBottomNavItems,
  getMasterNavItems,
  getMasterSettingsItems,
  getTenantBottomNavItems,
  getTenantNavItems,
  getTenantSettingsItems,
  isImmersivePath,
  isMasterSettingsPath,
  isSettingsPath,
  paths,
  routeComponents,
  routeTo,
  ROUTES,
} from "@/routing";
import type { UserFeatures } from "@/services/profileService";

const allFeatures: UserFeatures = {
  conversations: true,
  reports: true,
  settings: true,
  botView: true,
  botControl: true,
  scheduleControl: true,
  salesManagement: true,
  socialPostings: true,
  controlEtapas: true,
  superadmin: true,
};

const noFeatures: UserFeatures = {
  conversations: false,
  reports: false,
  settings: false,
  botView: false,
  botControl: false,
  scheduleControl: false,
  salesManagement: false,
  socialPostings: false,
  controlEtapas: false,
  superadmin: false,
};

describe("routing contract", () => {
  it("keeps every route path unique", () => {
    const paths = ROUTES.map((route) => route.path);
    expect(new Set(paths).size).toBe(paths.length);
  });

  it("maps every active route to a React component", () => {
    const activePaths = ROUTES.filter((route) => !route.legacy).map((route) => route.path);
    expect(Object.keys(routeComponents).sort()).toEqual(activePaths.sort());
  });

  it("does not expose legacy routes in navigation getters", () => {
    const legacyPaths = new Set(ROUTES.filter((route) => route.legacy).map((route) => route.path));
    const navItems = [
      ...getTenantNavItems({ features: allFeatures, permisos: ["metricas_supervision", "configuracion_comercial", "integraciones", "administracion"] }),
      ...getTenantSettingsItems({ features: allFeatures, permisos: ["metricas_supervision", "configuracion_comercial", "integraciones", "administracion"] }),
      ...getTenantBottomNavItems({ features: allFeatures, permisos: ["metricas_supervision", "configuracion_comercial", "integraciones", "administracion"] }),
      ...getMasterNavItems({ features: allFeatures, permisos: [] }),
      ...getMasterSettingsItems({ features: allFeatures, permisos: [] }),
      ...getMasterBottomNavItems({ features: allFeatures, permisos: [] }),
    ];

    expect(navItems.some((item) => legacyPaths.has(item.to))).toBe(false);
  });

  it("keeps known legacy redirects stable", () => {
    expect(getLegacyRedirects()).toEqual(
      expect.arrayContaining([
        { path: "/", redirectTarget: paths.login },
        { path: "/accesos/welcome", redirectTarget: paths.home },
        { path: "/accesos", redirectTarget: paths.home },
        { path: "/master", redirectTarget: paths.masterHome },
      ]),
    );
  });

  it("filters tenant navigation by feature and permission metadata", () => {
    const lockedCtx = { features: noFeatures, permisos: [] };
    expect(getTenantNavItems(lockedCtx).map((item) => item.to)).toEqual([paths.home]);
    expect(getTenantSettingsItems(lockedCtx)).toEqual([]);
    expect(getTenantBottomNavItems(lockedCtx).map((item) => item.to)).toEqual([
      paths.home,
      paths.profile,
    ]);

    const supervisorCtx = { features: noFeatures, permisos: ["configuracion_comercial"] };
    expect(getTenantSettingsItems(supervisorCtx).map((item) => item.to)).toContain(
      paths.settingsAssignment,
    );
  });

  it("derives layout path categories from route metadata", () => {
    expect(isImmersivePath(paths.metaInbox)).toBe(true);
    expect(isImmersivePath("/master/settings/tenants/tenant-a/usuarios")).toBe(true);
    expect(isImmersivePath(paths.home)).toBe(false);

    expect(isSettingsPath(paths.settings)).toBe(true);
    expect(isSettingsPath(paths.settingsUsers)).toBe(true);
    expect(isSettingsPath(paths.metaInbox)).toBe(false);

    expect(getMasterNavItems({ features: allFeatures, permisos: [] }).map((item) => item.to)).toEqual([
      paths.masterHome,
      paths.masterProfile,
    ]);
    expect(getMasterSettingsItems({ features: allFeatures, permisos: [] }).map((item) => item.to)).toEqual([
      paths.masterTenants,
      paths.masterUsers,
      paths.masterPlatformUsers,
      paths.masterWaControl,
    ]);
    expect(isMasterSettingsPath(paths.masterTenants)).toBe(true);
    expect(isMasterSettingsPath(paths.masterSettings)).toBe(true);
    expect(isMasterSettingsPath(paths.masterProfile)).toBe(false);

    expect(getMasterBottomNavItems({ features: allFeatures, permisos: [] }).map((item) => item.to)).toEqual([
      paths.masterHome,
      paths.masterSettings,
      paths.masterProfile,
    ]);
  });

  it("builds dynamic and querystring routes in one place", () => {
    expect(routeTo.masterTenantUsers("tenant-1")).toBe("/master/settings/tenants/tenant-1/usuarios");
    expect(routeTo.metaInboxBySession("A/B C")).toBe("/tenant/threads?sessionId=A%2FB%20C");
    expect(routeTo.metaInboxByActor("actor@wa")).toBe("/tenant/threads?actor=actor%40wa");
  });
});
