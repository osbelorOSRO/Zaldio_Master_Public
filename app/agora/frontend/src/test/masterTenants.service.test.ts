import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  archiveMasterTenant,
  createMasterTenant,
  deleteMasterTenantSession,
  createMasterTenantSession,
  getMasterTenantStatus,
  listMasterTenants,
  replaceMasterTenantPhones,
  reactivateMasterTenant,
  runMasterTenantSessionCommand,
  suspendMasterTenant,
} from "@/modules/master/services/masterTenants.service";

const mockApiClient = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  delete: vi.fn(),
}));

vi.mock("@/lib/apiClient", () => ({
  default: mockApiClient,
}));

describe("masterTenants.service", () => {
  beforeEach(() => {
    mockApiClient.get.mockReset();
    mockApiClient.post.mockReset();
    mockApiClient.delete.mockReset();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("lista tenants desde /api/master/tenants", async () => {
    mockApiClient.get.mockResolvedValueOnce({ data: [{ id: "tenant-a" }] });

    const result = await listMasterTenants();

    expect(result).toEqual([{ id: "tenant-a" }]);
    expect(mockApiClient.get).toHaveBeenCalledWith(
      expect.stringContaining("/api/master/tenants"),
    );
  });

  it("crea tenant por POST /api/master/tenants", async () => {
    mockApiClient.post.mockResolvedValueOnce({ data: { id: "tenant-a" } });

    const result = await createMasterTenant({
      id: "tenant-a",
      name: "Tenant A",
      subdomain: "tenant-a",
      dbMode: "internal",
    });

    expect(result.id).toBe("tenant-a");
    expect(mockApiClient.post).toHaveBeenCalledWith(
      expect.stringContaining("/api/master/tenants"),
      expect.objectContaining({ id: "tenant-a" }),
    );
  });

  it("crea tenant externo por POST /api/master/tenants/external-db", async () => {
    mockApiClient.post.mockResolvedValueOnce({ data: { id: "tenant-x" } });

    await createMasterTenant({
      id: "tenant-x",
      name: "Tenant X",
      subdomain: "tenant-x",
      dbMode: "external",
      operationalDbName: "tenant_x",
      operationalDbHost: "db.example.com",
    });

    expect(mockApiClient.post.mock.calls[0][0]).toContain("/api/master/tenants/external-db");
  });

  it("consulta estado, reemplaza telefonos y crea session", async () => {
    mockApiClient.get.mockResolvedValueOnce({ data: { tenant: { id: "tenant-a" } } });
    mockApiClient.post
      .mockResolvedValueOnce({ data: { items: [{ phone: "56911111111" }], total: 1 } })
      .mockResolvedValueOnce({ data: { session: { sessionId: "tenant-a-main" } } });

    await getMasterTenantStatus("tenant-a");
    await replaceMasterTenantPhones("tenant-a", [{ phone: "56911111111" }]);
    await createMasterTenantSession("tenant-a", { sessionId: "tenant-a-main" });

    expect(mockApiClient.get.mock.calls[0][0]).toContain("/api/master/tenants/tenant-a/status");
    expect(mockApiClient.post.mock.calls[0][0]).toContain("/api/master/tenants/tenant-a/phones");
    expect(mockApiClient.post.mock.calls[1][0]).toContain("/api/master/tenants/tenant-a/sessions");
  });

  it("suspende, reactiva y archiva por endpoints dedicados", async () => {
    mockApiClient.post
      .mockResolvedValueOnce({ data: { status: "suspended" } })
      .mockResolvedValueOnce({ data: { status: "active" } })
      .mockResolvedValueOnce({ data: { status: "archived" } });

    await suspendMasterTenant("tenant-a");
    await reactivateMasterTenant("tenant-a");
    await archiveMasterTenant("tenant-a");

    expect(mockApiClient.post.mock.calls[0][0]).toContain("/api/master/tenants/tenant-a/suspend");
    expect(mockApiClient.post.mock.calls[1][0]).toContain("/api/master/tenants/tenant-a/reactivate");
    expect(mockApiClient.post.mock.calls[2][0]).toContain("/api/master/tenants/tenant-a/archive");
  });

  it("ejecuta comando de session sobre endpoint dedicado", async () => {
    mockApiClient.post.mockResolvedValueOnce({ data: { sessions: { items: [] } } });

    await runMasterTenantSessionCommand("tenant-a", "tenant-a-main", "restart");

    expect(mockApiClient.post.mock.calls[0][0]).toContain(
      "/api/master/tenants/tenant-a/sessions/tenant-a-main/restart",
    );
  });

  it("elimina una sesión por endpoint dedicado", async () => {
    mockApiClient.delete.mockResolvedValueOnce({ data: { deleted: true } });

    await deleteMasterTenantSession("tenant-a", "tenant-a-secondary");

    expect(mockApiClient.delete.mock.calls[0][0]).toContain(
      "/api/master/tenants/tenant-a/sessions/tenant-a-secondary",
    );
  });
});
