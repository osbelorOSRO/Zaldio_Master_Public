import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import StageTemplatesPage from "@/modules/tenant/settings/stages/StageTemplatesPage";
import type { StageTemplate } from "@/types/stageTemplates";

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: 0, staleTime: 0 } } });
  return render(
    <QueryClientProvider client={qc}><StageTemplatesPage /></QueryClientProvider>,
  );
}

// ── Mocks ─────────────────────────────────────────────────────────────────────

const mockListStageTemplates = vi.fn();
const mockCreateStageTemplate = vi.fn();
const mockUpdateStageTemplate = vi.fn();
const mockDeleteStageTemplate = vi.fn();

vi.mock("@/services/stageTemplates.service", () => ({
  listStageTemplates: (...a: unknown[]) => mockListStageTemplates(...a),
  createStageTemplate: (...a: unknown[]) => mockCreateStageTemplate(...a),
  updateStageTemplate: (...a: unknown[]) => mockUpdateStageTemplate(...a),
  deleteStageTemplate: (...a: unknown[]) => mockDeleteStageTemplate(...a),
}));

// ── Fixtures ──────────────────────────────────────────────────────────────────

const makeTemplate = (overrides: Partial<StageTemplate> = {}): StageTemplate => ({
  id: "tpl-1",
  stage_actual: "intencion_ofertas",
  posicion: 1,
  posibles_match: "quiero ver planes|ofertas",
  es_fallback: false,
  procesa_datos: false,
  dato_esperado: null,
  nuevo_stage: "offers_shown",
  tipo_respuesta: "catalogo",
  activo: true,
  stage_route: null,
  modo_default: null,
  factible: true,
  decision: "offer",
  accion: "enviar",
  thread_flow: "offers_first",
  flow_order: 0,
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
  ...overrides,
});

beforeEach(() => {
  vi.clearAllMocks();
  mockListStageTemplates.mockResolvedValue([]);
  vi.stubGlobal("confirm", vi.fn().mockReturnValue(true));
});

afterEach(() => {
  vi.useRealTimers();
});

// ── Tests ─────────────────────────────────────────────────────────────────────

describe("StageTemplatesPage", () => {
  it("carga y muestra los templates", async () => {
    mockListStageTemplates.mockResolvedValue([makeTemplate()]);
    renderPage();
    await waitFor(() => expect(screen.getByText("intencion_ofertas")).toBeInTheDocument());
    expect(screen.getByText("offers_shown")).toBeInTheDocument();
  });

  it("muestra 'Sin registros' cuando no hay templates", async () => {
    renderPage();
    await waitFor(() => expect(screen.getByText("Sin registros")).toBeInTheDocument());
  });

  it("muestra el error si falla la carga", async () => {
    mockListStageTemplates.mockRejectedValue(new Error("fail"));
    renderPage();
    await waitFor(() => expect(screen.getByText("fail")).toBeInTheDocument());
  });

  it("filtra en el servidor tras el debounce y muestra el mensaje de sin resultados", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    try {
      mockListStageTemplates.mockResolvedValueOnce([makeTemplate()]);
      renderPage();
      await waitFor(() => expect(screen.getByText("intencion_ofertas")).toBeInTheDocument());

      mockListStageTemplates.mockResolvedValueOnce([]);
      await user.type(screen.getByLabelText("Filtrar por stage_actual"), "no-existe");
      await vi.advanceTimersByTimeAsync(400);

      await waitFor(() => expect(mockListStageTemplates).toHaveBeenCalledWith("no-existe"));
      await waitFor(() => expect(screen.getByText('Sin resultados para "no-existe"')).toBeInTheDocument());
    } finally {
      vi.useRealTimers();
    }
  });

  describe("crear template", () => {
    it("el boton guardar esta deshabilitado hasta completar los campos requeridos", async () => {
      const user = userEvent.setup();
      renderPage();
      await waitFor(() => expect(screen.getByText("Sin registros")).toBeInTheDocument());
      await user.click(screen.getByRole("button", { name: /^nuevo$/i }));
      expect(screen.getByRole("button", { name: /guardar/i })).toBeDisabled();
      await user.type(screen.getByLabelText(/^stage_actual/i), "intencion_requisitos");
      await user.type(screen.getByLabelText(/^nuevo_stage/i), "precheck_shown");
      await user.type(screen.getByLabelText(/^posibles_match/i), "quiero requisitos");
      await user.type(screen.getByLabelText(/^tipo_respuesta/i), "formulario");
      expect(screen.getByRole("button", { name: /guardar/i })).toBeEnabled();
    });

    it("crea el template y cierra el modal", async () => {
      mockCreateStageTemplate.mockResolvedValue(makeTemplate({ id: "tpl-2", stage_actual: "intencion_requisitos" }));
      const user = userEvent.setup();
      renderPage();
      await waitFor(() => expect(screen.getByText("Sin registros")).toBeInTheDocument());
      await user.click(screen.getByRole("button", { name: /^nuevo$/i }));
      await user.type(screen.getByLabelText(/^stage_actual/i), "intencion_requisitos");
      await user.type(screen.getByLabelText(/^nuevo_stage/i), "precheck_shown");
      await user.type(screen.getByLabelText(/^posibles_match/i), "quiero requisitos");
      await user.type(screen.getByLabelText(/^tipo_respuesta/i), "formulario");
      await user.click(screen.getByRole("button", { name: /guardar/i }));
      await waitFor(() =>
        expect(mockCreateStageTemplate).toHaveBeenCalledWith(
          expect.objectContaining({ stage_actual: "intencion_requisitos", nuevo_stage: "precheck_shown" }),
        ),
      );
      await waitFor(() => expect(screen.queryByText("Nuevo Template")).not.toBeInTheDocument());
    });
  });

  describe("editar template", () => {
    it("precarga el formulario y guarda los cambios", async () => {
      mockListStageTemplates.mockResolvedValue([makeTemplate()]);
      mockUpdateStageTemplate.mockResolvedValue(makeTemplate({ nuevo_stage: "offers_updated" }));
      const user = userEvent.setup();
      renderPage();
      await waitFor(() => expect(screen.getByText("intencion_ofertas")).toBeInTheDocument());
      await user.click(screen.getByRole("button", { name: /editar etapa/i }));
      const nuevoStageInput = screen.getByLabelText(/^nuevo_stage/i);
      expect(nuevoStageInput).toHaveValue("offers_shown");
      await user.clear(nuevoStageInput);
      await user.type(nuevoStageInput, "offers_updated");
      await user.click(screen.getByRole("button", { name: /guardar/i }));
      await waitFor(() =>
        expect(mockUpdateStageTemplate).toHaveBeenCalledWith(
          "tpl-1",
          expect.objectContaining({ nuevo_stage: "offers_updated" }),
        ),
      );
    });
  });

  describe("eliminar template", () => {
    it("no elimina si confirm() = false", async () => {
      vi.stubGlobal("confirm", vi.fn().mockReturnValue(false));
      mockListStageTemplates.mockResolvedValue([makeTemplate()]);
      const user = userEvent.setup();
      renderPage();
      await waitFor(() => expect(screen.getByText("intencion_ofertas")).toBeInTheDocument());
      await user.click(screen.getByRole("button", { name: /eliminar etapa/i }));
      expect(mockDeleteStageTemplate).not.toHaveBeenCalled();
    });

    it("elimina el template cuando se confirma", async () => {
      mockListStageTemplates.mockResolvedValue([makeTemplate()]);
      mockDeleteStageTemplate.mockResolvedValue(undefined);
      const user = userEvent.setup();
      renderPage();
      await waitFor(() => expect(screen.getByText("intencion_ofertas")).toBeInTheDocument());
      await user.click(screen.getByRole("button", { name: /eliminar etapa/i }));
      await waitFor(() => expect(mockDeleteStageTemplate).toHaveBeenCalledWith("tpl-1"));
      await waitFor(() => expect(screen.getByText("Sin registros")).toBeInTheDocument());
    });
  });
});
