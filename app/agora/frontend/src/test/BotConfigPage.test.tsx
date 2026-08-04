import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import BotConfigPage from "@/modules/tenant/settings/integrations/BotConfigPage";
import type { IntegrationConfig, IntegrationType } from "@/services/integrationConfig.service";

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: 0, staleTime: 0 } } });
  return render(
    <QueryClientProvider client={qc}><BotConfigPage /></QueryClientProvider>,
  );
}

// ── Mocks ─────────────────────────────────────────────────────────────────────

const mockGetAllIntegrationConfigs = vi.fn();
const mockUpdateIntegrationConfig = vi.fn();

vi.mock("@/services/integrationConfig.service", () => ({
  getAllIntegrationConfigs: (...a: unknown[]) => mockGetAllIntegrationConfigs(...a),
  updateIntegrationConfig: (...a: unknown[]) => mockUpdateIntegrationConfig(...a),
}));

// ── Fixtures ──────────────────────────────────────────────────────────────────

const makeConfig = (type: IntegrationType, overrides: Partial<IntegrationConfig> = {}): IntegrationConfig => ({
  id: 1,
  integration_type: type,
  welcome_enabled: false,
  welcome_text: null,
  simplifica_enabled: false,
  enabled_tramites: null,
  updated_at: "2026-01-01T00:00:00Z",
  ...overrides,
});

const allChannelConfigs = (overrides: Partial<Record<IntegrationType, Partial<IntegrationConfig>>> = {}) =>
  (["WHATSAPP", "META_PAGE", "META_INSTAGRAM", "FCA"] as const).map((type) =>
    makeConfig(type, overrides[type]),
  );

beforeEach(() => {
  vi.clearAllMocks();
  mockGetAllIntegrationConfigs.mockResolvedValue(allChannelConfigs());
});

// ── Tests ─────────────────────────────────────────────────────────────────────

describe("BotConfigPage", () => {
  it("muestra 'Cargando...' antes de que resuelva la carga", () => {
    mockGetAllIntegrationConfigs.mockReturnValue(new Promise(() => {}));
    renderPage();
    expect(screen.getByText("Cargando...")).toBeInTheDocument();
  });

  it("muestra el error si falla la carga", async () => {
    mockGetAllIntegrationConfigs.mockRejectedValue(new Error("fail"));
    renderPage();
    await waitFor(() => expect(screen.getByText("No se pudo cargar la configuración")).toBeInTheDocument());
  });

  it("arranca en la tab WhatsApp", async () => {
    renderPage();
    await waitFor(() => expect(screen.getByText("Canal WhatsApp vía Baileys (wa-backend)")).toBeInTheDocument());
  });

  it("cambia de canal al hacer click en otra tab", async () => {
    const user = userEvent.setup();
    renderPage();
    await waitFor(() => expect(screen.getByText("Canal WhatsApp vía Baileys (wa-backend)")).toBeInTheDocument());
    await user.click(screen.getByRole("button", { name: "Marketplace" }));
    expect(screen.getByText("Facebook Marketplace vía fb-go (transporte MQTT)")).toBeInTheDocument();
  });

  it("activar el saludo llama a updateIntegrationConfig y muestra el campo de texto", async () => {
    mockUpdateIntegrationConfig.mockResolvedValue(makeConfig("WHATSAPP", { welcome_enabled: true }));
    const user = userEvent.setup();
    renderPage();
    await waitFor(() => expect(screen.getByText("Canal WhatsApp vía Baileys (wa-backend)")).toBeInTheDocument());
    await user.click(screen.getByRole("button", { name: "Saludo activo" }));
    expect(mockUpdateIntegrationConfig).toHaveBeenCalledWith("WHATSAPP", { welcome_enabled: true });
    await waitFor(() => expect(screen.getByText("Texto del saludo")).toBeInTheDocument());
  });

  it("edita y guarda el texto del saludo", async () => {
    mockGetAllIntegrationConfigs.mockResolvedValue(allChannelConfigs({ WHATSAPP: { welcome_enabled: true } }));
    mockUpdateIntegrationConfig.mockResolvedValue(
      makeConfig("WHATSAPP", { welcome_enabled: true, welcome_text: "Hola, bienvenido" }),
    );
    const user = userEvent.setup();
    renderPage();
    await waitFor(() => expect(screen.getByText("Texto del saludo")).toBeInTheDocument());
    await user.click(screen.getAllByRole("button", { name: "Editar configuración" })[0]);
    await user.type(screen.getByPlaceholderText("Escribe el mensaje de bienvenida..."), "Hola, bienvenido");
    await user.click(screen.getByRole("button", { name: /guardar/i }));
    await waitFor(() =>
      expect(mockUpdateIntegrationConfig).toHaveBeenCalledWith("WHATSAPP", { welcome_text: "Hola, bienvenido" }),
    );
  });

  it("cada canal mantiene su propia configuración independiente", async () => {
    mockGetAllIntegrationConfigs.mockResolvedValue(
      allChannelConfigs({ FCA: { welcome_enabled: true } }),
    );
    const user = userEvent.setup();
    renderPage();
    await waitFor(() => expect(screen.getByText("Canal WhatsApp vía Baileys (wa-backend)")).toBeInTheDocument());
    expect(screen.queryByText("Texto del saludo")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Marketplace" }));
    expect(screen.getByText("Texto del saludo")).toBeInTheDocument();
  });
});
