import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import FcaConfigPage from "@/modules/tenant/settings/integrations/FcaConfigPage";
import type { FcaSession } from "@/services/fcaConfig.service";

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: 0, staleTime: 0 } } });
  return render(
    <QueryClientProvider client={qc}><FcaConfigPage /></QueryClientProvider>,
  );
}

// ── Mocks ─────────────────────────────────────────────────────────────────────

const mockListFcaSessions = vi.fn();
const mockCreateFcaSession = vi.fn();
const mockDeleteFcaSession = vi.fn();
const mockUpdateFcaSession = vi.fn();
const mockRevealFcaSessionField = vi.fn();

vi.mock("@/services/fcaConfig.service", () => ({
  listFcaSessions: (...a: unknown[]) => mockListFcaSessions(...a),
  createFcaSession: (...a: unknown[]) => mockCreateFcaSession(...a),
  deleteFcaSession: (...a: unknown[]) => mockDeleteFcaSession(...a),
  updateFcaSession: (...a: unknown[]) => mockUpdateFcaSession(...a),
  revealFcaSessionField: (...a: unknown[]) => mockRevealFcaSessionField(...a),
}));

const mockSocketOn = vi.fn();
const mockSocketOff = vi.fn();
const mockConnectSocket = vi.fn();
vi.mock("@/services/socket", () => ({
  connectSocket: () => mockConnectSocket(),
  getCachedFcaMqttStatuses: () => ({}),
  getSocket: () => ({ on: mockSocketOn, off: mockSocketOff }),
}));

// ── Fixtures ──────────────────────────────────────────────────────────────────

const makeSession = (overrides: Partial<FcaSession> = {}): FcaSession => ({
  session_key: "perfil-1",
  display_name: "Perfil de ventas 1",
  enabled: true,
  fb_user_id: "1000001",
  fb_user_name: "Juan Vendedor",
  app_state: null,
  updated_at: "2026-01-01T00:00:00Z",
  ...overrides,
});

beforeEach(() => {
  vi.clearAllMocks();
  mockListFcaSessions.mockResolvedValue([]);
  vi.stubGlobal("confirm", vi.fn().mockReturnValue(true));
});

// ── Tests ─────────────────────────────────────────────────────────────────────

describe("FcaConfigPage", () => {
  it("muestra las sesiones cargadas en la tabla", async () => {
    mockListFcaSessions.mockResolvedValue([makeSession()]);
    renderPage();
    await waitFor(() => expect(screen.getByText("perfil-1")).toBeInTheDocument());
    expect(screen.getAllByText("Perfil de ventas 1").length).toBeGreaterThan(0);
  });

  it("muestra mensaje cuando no hay sesiones", async () => {
    renderPage();
    await waitFor(() => expect(screen.getByText("No hay sesiones de Facebook configuradas todavía.")).toBeInTheDocument());
  });

  it("muestra error si falla la carga", async () => {
    mockListFcaSessions.mockRejectedValue(new Error("fail"));
    renderPage();
    await waitFor(() => expect(screen.getByText("No se pudieron cargar las sesiones")).toBeInTheDocument());
  });

  it("selecciona automáticamente la primera sesión y muestra el detalle", async () => {
    mockListFcaSessions.mockResolvedValue([makeSession()]);
    renderPage();
    await waitFor(() => expect(screen.getByText("Estado — perfil-1")).toBeInTheDocument());
    expect(screen.getByText("Identidad conectada")).toBeInTheDocument();
  });

  it("cambia a la tab Sesión y muestra el campo AppState", async () => {
    mockListFcaSessions.mockResolvedValue([makeSession()]);
    const user = userEvent.setup();
    renderPage();
    await waitFor(() => expect(screen.getByText("Estado — perfil-1")).toBeInTheDocument());
    await user.click(screen.getByRole("button", { name: /^sesión$/i }));
    expect(screen.getByText("AppState")).toBeInTheDocument();
  });

  it("togglear el estado habilitado llama a updateFcaSession", async () => {
    mockListFcaSessions.mockResolvedValue([makeSession({ enabled: false })]);
    mockUpdateFcaSession.mockResolvedValue(makeSession({ enabled: true }));
    const user = userEvent.setup();
    renderPage();
    await waitFor(() => expect(screen.getByText("Estado — perfil-1")).toBeInTheDocument());
    await user.click(screen.getByRole("button", { name: /estado de la sesión/i }));
    expect(mockUpdateFcaSession).toHaveBeenCalledWith("perfil-1", { enabled: true });
  });

  it("edita un campo (nombre visible) y guarda", async () => {
    mockListFcaSessions.mockResolvedValue([makeSession()]);
    mockUpdateFcaSession.mockResolvedValue(makeSession({ display_name: "Nuevo nombre" }));
    const user = userEvent.setup();
    renderPage();
    await waitFor(() => expect(screen.getByText("Estado — perfil-1")).toBeInTheDocument());
    const editButtons = screen.getAllByRole("button", { name: /editar configuración/i });
    await user.click(editButtons[0]);
    const input = screen.getByPlaceholderText("Perfil de ventas 1");
    await user.type(input, "Nuevo nombre");
    await user.click(screen.getByRole("button", { name: /guardar/i }));
    await waitFor(() =>
      expect(mockUpdateFcaSession).toHaveBeenCalledWith("perfil-1", { display_name: "Nuevo nombre" }),
    );
  });

  it("revela un campo sensible (app_state) al hacer click", async () => {
    mockListFcaSessions.mockResolvedValue([makeSession({ app_state: "***" })]);
    mockRevealFcaSessionField.mockResolvedValue("{\"cookies\":[]}");
    const user = userEvent.setup();
    renderPage();
    await waitFor(() => expect(screen.getByText("Estado — perfil-1")).toBeInTheDocument());
    await user.click(screen.getByRole("button", { name: /^sesión$/i }));
    await user.click(screen.getByRole("button", { name: "" }));
    await waitFor(() => expect(mockRevealFcaSessionField).toHaveBeenCalledWith("perfil-1", "app_state"));
  });

  describe("eliminar sesión", () => {
    it("no elimina si confirm() = false", async () => {
      vi.stubGlobal("confirm", vi.fn().mockReturnValue(false));
      mockListFcaSessions.mockResolvedValue([makeSession()]);
      const user = userEvent.setup();
      renderPage();
      await waitFor(() => expect(screen.getByText("perfil-1")).toBeInTheDocument());
      await user.click(screen.getByRole("button", { name: /eliminar sesión fca/i }));
      expect(mockDeleteFcaSession).not.toHaveBeenCalled();
    });

    it("elimina la sesión cuando se confirma", async () => {
      mockListFcaSessions.mockResolvedValue([makeSession()]);
      mockDeleteFcaSession.mockResolvedValue(undefined);
      const user = userEvent.setup();
      renderPage();
      await waitFor(() => expect(screen.getByText("perfil-1")).toBeInTheDocument());
      await user.click(screen.getByRole("button", { name: /eliminar sesión fca/i }));
      await waitFor(() => expect(mockDeleteFcaSession).toHaveBeenCalledWith("perfil-1"));
      await waitFor(() => expect(screen.getByText("No hay sesiones de Facebook configuradas todavía.")).toBeInTheDocument());
    });
  });

  describe("crear sesión", () => {
    it("valida el formato del session_key", async () => {
      const user = userEvent.setup();
      renderPage();
      await waitFor(() => expect(screen.getByText("No hay sesiones de Facebook configuradas todavía.")).toBeInTheDocument());
      await user.click(screen.getByRole("button", { name: /nueva sesión/i }));
      await user.type(screen.getByLabelText(/Identificador/), "Perfil Invalido!");
      expect(screen.getByText("Solo minúsculas, números y guiones.")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /crear sesión/i })).toBeDisabled();
    });

    it("crea la sesión y cierra el modal", async () => {
      mockCreateFcaSession.mockResolvedValue(makeSession({ session_key: "perfil-2" }));
      const user = userEvent.setup();
      renderPage();
      await waitFor(() => expect(screen.getByText("No hay sesiones de Facebook configuradas todavía.")).toBeInTheDocument());
      await user.click(screen.getByRole("button", { name: /nueva sesión/i }));
      await user.type(screen.getByLabelText(/Identificador/), "perfil-2");
      await user.click(screen.getByRole("button", { name: /crear sesión/i }));
      await waitFor(() => expect(mockCreateFcaSession).toHaveBeenCalledWith({ session_key: "perfil-2", display_name: undefined }));
      await waitFor(() => expect(screen.queryByText("Nueva sesión de Facebook")).not.toBeInTheDocument());
    });
  });

  describe("estado MQTT realtime", () => {
    it("actualiza el badge al recibir un evento fcaMqttStatus", async () => {
      mockListFcaSessions.mockResolvedValue([makeSession()]);
      renderPage();
      await waitFor(() => expect(screen.getByText("Estado — perfil-1")).toBeInTheDocument());
      expect(mockSocketOn).toHaveBeenCalledWith("fcaMqttStatus", expect.any(Function));
      const onStatus = mockSocketOn.mock.calls[0][1] as (payload: unknown) => void;
      act(() => {
        onStatus({ sessionKey: "perfil-1", mqtt_connected: true });
      });
      await waitFor(() => expect(screen.getAllByText("MQTT conectado").length).toBeGreaterThan(0));
    });
  });
});
