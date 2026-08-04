import { describe, expect, it } from "vitest";
import {
  canAccessRoute,
  canPerform,
  hasPermission,
  hasRole,
  type AccessUser,
} from "@/auth/access";
import type { RouteAccess } from "@/routing/types";
import type { UserFeatures } from "@/services/profileService";

const features = (overrides: Partial<UserFeatures> = {}): UserFeatures => ({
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
  ...overrides,
});

const user = (overrides: AccessUser = {}): AccessUser => ({
  rol: "agente",
  permisos: [],
  features: features(),
  ...overrides,
});

const access = (overrides: Partial<RouteAccess>): RouteAccess => ({
  feature: null,
  permission: null,
  permissionLogic: "OR",
  redirectTo: null,
  ...overrides,
});

describe("access helpers", () => {
  it("normalizes roles and permissions", () => {
    const current = user({ rol: " Admin ", permisos: [" METRICAS_SUPERVISION "] });

    expect(hasRole(current, "admin")).toBe(true);
    expect(hasPermission(current, "metricas_supervision")).toBe(true);
  });

  it("supports OR and AND permission logic", () => {
    const current = user({ permisos: ["metricas_supervision", "integraciones"] });

    expect(hasPermission(current, ["metricas_supervision", "administracion"], "OR")).toBe(true);
    expect(hasPermission(current, ["metricas_supervision", "administracion"], "AND")).toBe(false);
    expect(hasPermission(current, ["metricas_supervision", "integraciones"], "AND")).toBe(true);
  });

  it("evaluates route access with feature and permission requirements", () => {
    const current = user({
      features: features({ reports: true }),
      permisos: ["metricas_supervision"],
    });

    expect(canAccessRoute(current, access({ feature: "reports" }))).toBe(true);
    expect(canAccessRoute(current, access({ feature: "settings" }))).toBe(false);
    expect(canAccessRoute(current, access({ permission: "metricas_supervision" }))).toBe(true);
  });

  it("preserves MetaInbox action semantics", () => {
    expect(canPerform(user({ rol: "admin" }), "controlAgents")).toBe(false);
    expect(canPerform(user({ permisos: ["metricas_supervision"] }), "controlAgents")).toBe(true);
    expect(canPerform(user({ features: features({ superadmin: true }) }), "controlAgents")).toBe(false);

    expect(canPerform(user({ features: features({ superadmin: true }) }), "manageThreadAssignments")).toBe(false);
    expect(canPerform(user({ permisos: ["supervision_threads"] }), "manageThreadAssignments")).toBe(true);
  });
});
