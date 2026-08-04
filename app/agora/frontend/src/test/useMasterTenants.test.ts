import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act, waitFor } from "@testing-library/react";
import { useMasterTenants } from "@/modules/master/pages/hooks/useMasterTenants";
import type {
  MasterTenant,
  MasterTenantStatus,
} from "@/modules/master/services/masterTenants.service";

// ── Mocks ─────────────────────────────────────────────────────────────────────

const mockListMasterTenants = vi.fn();
const mockCreateMasterTenant = vi.fn();
const mockGetMasterTenantStatus = vi.fn();
const mockReplaceMasterTenantPhones = vi.fn();
const mockCreateMasterTenantSession = vi.fn();
const mockRunMasterTenantSessionCommand = vi.fn();
const mockDeleteMasterTenantSession = vi.fn();

vi.mock("@/modules/master/services/masterTenants.service", () => ({
  listMasterTenants: (...a: unknown[]) => mockListMasterTenants(...a),
  createMasterTenant: (...a: unknown[]) => mockCreateMasterTenant(...a),
  getMasterTenantStatus: (...a: unknown[]) => mockGetMasterTenantStatus(...a),
  replaceMasterTenantPhones: (...a: unknown[]) => mockReplaceMasterTenantPhones(...a),
  createMasterTenantSession: (...a: unknown[]) => mockCreateMasterTenantSession(...a),
  runMasterTenantSessionCommand: (...a: unknown[]) => mockRunMasterTenantSessionCommand(...a),
  deleteMasterTenantSession: (...a: unknown[]) => mockDeleteMasterTenantSession(...a),
}));

const mockSocketOn = vi.fn();
const mockSocketOff = vi.fn();
const mockSocketEmit = vi.fn();
const mockSocket = { on: mockSocketOn, off: mockSocketOff, emit: mockSocketEmit, connected: false };

vi.mock("@/modules/wa/services/waDashboard.service", () => ({
  connectWaDashboardSocket: () => mockSocket,
  disconnectWaDashboardSocket: vi.fn(),
}));

// ── Fixtures ──────────────────────────────────────────────────────────────────

const makeTenant = (overrides: Partial<MasterTenant> = {}): MasterTenant => ({
  id: "tenant-1",
  name: "Tenant Uno",
  subdomain: "uno",
  status: "active",
  dbMode: "internal",
  operationalDbName: null,
  operationalDbHost: null,
  backendUrl: null,
  notes: null,
  archivedAt: null,
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z",
  runtime: { frontendPublicUrl: null, websocketPublicUrl: null, waPublicUrl: null },
  ...overrides,
});

const makeStatus = (tenant: MasterTenant, overrides: Partial<MasterTenantStatus> = {}): MasterTenantStatus => ({
  tenant,
  phones: { items: [], total: 0 },
  runtime: {
    backend: { configured: true, apiOk: true, dbOk: true },
    waBackend: { configured: true, sessions: [] },
  },
  ...overrides,
});

beforeEach(() => {
  vi.clearAllMocks();
  mockListMasterTenants.mockResolvedValue([]);
  mockGetMasterTenantStatus.mockResolvedValue(makeStatus(makeTenant()));
});

// ── Tests ─────────────────────────────────────────────────────────────────────

describe("useMasterTenants", () => {
  describe("listado", () => {
    it("carga los tenants y selecciona el primero automáticamente", async () => {
      mockListMasterTenants.mockResolvedValue([makeTenant({ id: "t-1" }), makeTenant({ id: "t-2" })]);
      const { result } = renderHook(() => useMasterTenants());
      await waitFor(() => expect(result.current.loading).toBe(false));
      expect(result.current.selectedTenantId).toBe("t-1");
      expect(result.current.items).toHaveLength(2);
    });

    it("calcula los totales por estado", async () => {
      mockListMasterTenants.mockResolvedValue([
        makeTenant({ id: "t-1", status: "active" }),
        makeTenant({ id: "t-2", status: "suspended" }),
        makeTenant({ id: "t-3", status: "archived" }),
      ]);
      const { result } = renderHook(() => useMasterTenants());
      await waitFor(() => expect(result.current.loading).toBe(false));
      expect(result.current.totals).toEqual({ total: 3, active: 1, suspended: 1, archived: 1 });
    });

    it("muestra error si falla la carga", async () => {
      mockListMasterTenants.mockRejectedValue(new Error("network"));
      const { result } = renderHook(() => useMasterTenants());
      await waitFor(() => expect(result.current.error).toBe("network"));
    });
  });

  describe("alta de tenant", () => {
    it("crea el tenant, recarga la lista y selecciona el nuevo", async () => {
      mockCreateMasterTenant.mockResolvedValue(makeTenant({ id: "t-new" }));
      const { result } = renderHook(() => useMasterTenants());
      await waitFor(() => expect(result.current.loading).toBe(false));
      await act(async () => {
        await result.current.handleCreate({ preventDefault: vi.fn() } as unknown as React.FormEvent);
      });
      expect(mockCreateMasterTenant).toHaveBeenCalledOnce();
      expect(result.current.selectedTenantId).toBe("t-new");
    });

    it("guarda lastCreatedAdmin cuando el backend devuelve credenciales", async () => {
      mockCreateMasterTenant.mockResolvedValue(
        makeTenant({ id: "t-new", ...{ adminUsername: "admin.uno", invitationToken: "TOK-1" } }),
      );
      const { result } = renderHook(() => useMasterTenants());
      await waitFor(() => expect(result.current.loading).toBe(false));
      await act(async () => {
        await result.current.handleCreate({ preventDefault: vi.fn() } as unknown as React.FormEvent);
      });
      expect(result.current.lastCreatedAdmin).toEqual({ adminUsername: "admin.uno", invitationToken: "TOK-1" });
    });

    it("updateForm actualiza un campo del formulario", async () => {
      const { result } = renderHook(() => useMasterTenants());
      await waitFor(() => expect(result.current.loading).toBe(false));
      act(() => result.current.updateForm("name", "Nuevo Nombre"));
      expect(result.current.form.name).toBe("Nuevo Nombre");
    });
  });

  describe("acciones de estado (suspender/reactivar/archivar)", () => {
    it("aplica la accion, recarga la lista y el detalle si coincide con el seleccionado", async () => {
      mockListMasterTenants.mockResolvedValue([makeTenant({ id: "t-1" })]);
      const { result } = renderHook(() => useMasterTenants());
      await waitFor(() => expect(result.current.selectedTenantId).toBe("t-1"));
      mockGetMasterTenantStatus.mockClear();
      const action = vi.fn().mockResolvedValue(makeTenant({ id: "t-1", status: "suspended" }));
      await act(async () => {
        await result.current.applyStatusAction(action, "t-1");
      });
      expect(action).toHaveBeenCalledWith("t-1");
      expect(mockGetMasterTenantStatus).toHaveBeenCalledWith("t-1");
    });
  });

  describe("detalle del tenant seleccionado", () => {
    it("carga el status y los telefonos del tenant seleccionado", async () => {
      mockListMasterTenants.mockResolvedValue([makeTenant({ id: "t-1" })]);
      mockGetMasterTenantStatus.mockResolvedValue(
        makeStatus(makeTenant({ id: "t-1" }), {
          phones: { items: [{ phone: "+56911111111", label: "Ventas", sessionId: "s-1", createdAt: "", updatedAt: "" }], total: 1 },
        }),
      );
      const { result } = renderHook(() => useMasterTenants());
      await waitFor(() => expect(result.current.phoneDrafts).toHaveLength(1));
      expect(result.current.phoneDrafts[0].phone).toBe("+56911111111");
    });
  });

  describe("edicion de telefonos", () => {
    it("agrega, edita y elimina borradores localmente", async () => {
      const { result } = renderHook(() => useMasterTenants());
      await waitFor(() => expect(result.current.loading).toBe(false));
      act(() => result.current.addPhoneDraft());
      expect(result.current.phoneDrafts).toHaveLength(1);
      act(() => result.current.updatePhoneDraft(0, { phone: "+56922222222" }));
      expect(result.current.phoneDrafts[0].phone).toBe("+56922222222");
      act(() => result.current.removePhoneDraft(0));
      expect(result.current.phoneDrafts).toHaveLength(0);
    });

    it("savePhones envia solo los telefonos no vacios y refresca el detalle", async () => {
      mockListMasterTenants.mockResolvedValue([makeTenant({ id: "t-1" })]);
      mockReplaceMasterTenantPhones.mockResolvedValue(undefined);
      const { result } = renderHook(() => useMasterTenants());
      await waitFor(() => expect(result.current.selectedTenantId).toBe("t-1"));
      act(() => result.current.addPhoneDraft());
      act(() => result.current.updatePhoneDraft(0, { phone: "+56933333333" }));
      act(() => result.current.addPhoneDraft());
      await act(async () => { await result.current.savePhones(); });
      expect(mockReplaceMasterTenantPhones).toHaveBeenCalledWith("t-1", [
        { phone: "+56933333333", label: undefined, sessionId: undefined },
      ]);
    });
  });

  describe("sesiones", () => {
    it("createSession crea la sesion, resetea el formulario y refresca el detalle", async () => {
      mockListMasterTenants.mockResolvedValue([makeTenant({ id: "t-1" })]);
      mockCreateMasterTenantSession.mockResolvedValue(undefined);
      const { result } = renderHook(() => useMasterTenants());
      await waitFor(() => expect(result.current.selectedTenantId).toBe("t-1"));
      act(() => result.current.setSessionForm({ sessionId: "s-nueva", authFolder: "", label: "", start: true }));
      await act(async () => {
        await result.current.createSession({ preventDefault: vi.fn() } as unknown as React.FormEvent);
      });
      expect(mockCreateMasterTenantSession).toHaveBeenCalledWith(
        "t-1",
        expect.objectContaining({ sessionId: "s-nueva" }),
      );
      expect(result.current.sessionForm.sessionId).toBe("");
    });

    it("runSessionAction ejecuta el comando y refresca el detalle", async () => {
      mockListMasterTenants.mockResolvedValue([makeTenant({ id: "t-1" })]);
      mockRunMasterTenantSessionCommand.mockResolvedValue(undefined);
      const { result } = renderHook(() => useMasterTenants());
      await waitFor(() => expect(result.current.selectedTenantId).toBe("t-1"));
      await act(async () => {
        await result.current.runSessionAction("s-1", "restart");
      });
      expect(mockRunMasterTenantSessionCommand).toHaveBeenCalledWith("t-1", "s-1", "restart");
    });

    it("runSessionAction elimina la sesión cuando se pide delete", async () => {
      mockListMasterTenants.mockResolvedValue([makeTenant({ id: "t-1" })]);
      mockDeleteMasterTenantSession.mockResolvedValue(undefined);
      const { result } = renderHook(() => useMasterTenants());
      await waitFor(() => expect(result.current.selectedTenantId).toBe("t-1"));
      await act(async () => {
        await result.current.runSessionAction("s-2", "delete");
      });
      expect(mockDeleteMasterTenantSession).toHaveBeenCalledWith("t-1", "s-2");
    });
  });

  describe("portapapeles", () => {
    it("copia el valor y setea copiedKey temporalmente", async () => {
      const writeText = vi.fn().mockResolvedValue(undefined);
      Object.assign(navigator, { clipboard: { writeText } });
      const { result } = renderHook(() => useMasterTenants());
      await waitFor(() => expect(result.current.loading).toBe(false));

      vi.useFakeTimers();
      try {
        await act(async () => {
          await result.current.copyToClipboard("token-1", "ABC123");
        });
        expect(writeText).toHaveBeenCalledWith("ABC123");
        expect(result.current.copiedKey).toBe("token-1");
        act(() => { vi.advanceTimersByTime(1200); });
        expect(result.current.copiedKey).toBeNull();
      } finally {
        vi.useRealTimers();
      }
    });
  });

  describe("realtime de sesiones WA", () => {
    it("se suscribe al evento 'sessions' y actualiza solo las del tenant seleccionado", async () => {
      mockListMasterTenants.mockResolvedValue([makeTenant({ id: "t-1" })]);
      mockGetMasterTenantStatus.mockResolvedValue(makeStatus(makeTenant({ id: "t-1" })));
      const { result } = renderHook(() => useMasterTenants());
      await waitFor(() => expect(result.current.selectedTenantId).toBe("t-1"));
      await waitFor(() => expect(mockSocketOn).toHaveBeenCalledWith("sessions", expect.any(Function)));

      // El efecto de socket depende de selectedTenantId y se re-suscribe cuando
      // cambia (null -> "t-1"); tomamos el ultimo registro, que es el listener
      // vigente (el anterior, con selectedTenantId=null en su closure, ya se
      // desuscribio via socket.off aunque el mock no lo borre de .mock.calls).
      const sessionsCalls = mockSocketOn.mock.calls.filter(([event]) => event === "sessions");
      const onSessions = sessionsCalls[sessionsCalls.length - 1][1] as (p: unknown) => void;
      act(() => {
        onSessions({
          items: [
            { sessionId: "s-a", tenantId: "t-1" },
            { sessionId: "s-b", tenantId: "otro-tenant" },
          ],
        });
      });
      await waitFor(() => expect(result.current.sessions).toEqual([{ sessionId: "s-a", tenantId: "t-1" }]));
    });
  });
});
