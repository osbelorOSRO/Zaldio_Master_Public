import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import OffersPage from "@/modules/tenant/settings/offers/OffersPage";
import type { Offer } from "@/types/offers";

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: 0, staleTime: 0 } } });
  return render(
    <QueryClientProvider client={qc}><OffersPage /></QueryClientProvider>,
  );
}

// ── Mocks ─────────────────────────────────────────────────────────────────────

const mockListOffers = vi.fn();
const mockCreateOffer = vi.fn();
const mockUpdateOffer = vi.fn();
const mockDeleteOffer = vi.fn();

vi.mock("@/services/offers.service", () => ({
  listOffers: (...a: unknown[]) => mockListOffers(...a),
  createOffer: (...a: unknown[]) => mockCreateOffer(...a),
  updateOffer: (...a: unknown[]) => mockUpdateOffer(...a),
  deleteOffer: (...a: unknown[]) => mockDeleteOffer(...a),
}));

// ── Fixtures ──────────────────────────────────────────────────────────────────

const makeOffer = (overrides: Partial<Offer> = {}): Offer => ({
  codigo: "OF-01",
  nombre: "Plan 5G Libre 20 GB",
  precio_base: "19990",
  tipo: "individual",
  descripcion: "Plan individual con 20 GB",
  lineas: 1,
  aplica_alta: false,
  aplica_salta: false,
  aplica_post_a_post: false,
  aplica_pre_a_post: false,
  url_archivo: null,
  precio_normal: 25990,
  duracion_precio: "12 meses",
  gigas: 20,
  minutos: "ilimitados",
  tiene_redes_libres: true,
  roaming: null,
  precio_unico: false,
  ...overrides,
});

beforeEach(() => {
  vi.clearAllMocks();
  mockListOffers.mockResolvedValue([]);
  vi.stubGlobal("confirm", vi.fn().mockReturnValue(true));
});

// ── Tests ─────────────────────────────────────────────────────────────────────

describe("OffersPage", () => {
  it("carga y muestra las ofertas", async () => {
    mockListOffers.mockResolvedValue([makeOffer()]);
    renderPage();
    await waitFor(() => expect(screen.getByText("OF-01")).toBeInTheDocument());
    expect(screen.getByText("Plan 5G Libre 20 GB")).toBeInTheDocument();
  });

  it("presenta precio único como precio permanente", async () => {
    mockListOffers.mockResolvedValue([
      makeOffer({
        precio_base: "5990",
        precio_normal: 10990,
        duracion_precio: "6 meses",
        precio_unico: true,
      }),
    ]);
    renderPage();
    await waitFor(() => expect(screen.getByText("OF-01")).toBeInTheDocument());
    expect(screen.getByText("$5.990/mes")).toBeInTheDocument();
    expect(screen.getByText("No aplica")).toBeInTheDocument();
    expect(screen.getByText("para siempre")).toBeInTheDocument();
    expect(screen.queryByText("$10.990")).not.toBeInTheDocument();
  });

  it("muestra 'Sin registros' cuando no hay ofertas", async () => {
    renderPage();
    await waitFor(() => expect(screen.getByText("Sin registros")).toBeInTheDocument());
  });

  it("muestra el error si falla la carga", async () => {
    mockListOffers.mockRejectedValue(new Error("fail"));
    renderPage();
    await waitFor(() => expect(screen.getByText("fail")).toBeInTheDocument());
  });

  it("filtra por búsqueda de código, nombre o descripción", async () => {
    mockListOffers.mockResolvedValue([
      makeOffer({ codigo: "OF-01", nombre: "Plan Uno" }),
      makeOffer({ codigo: "OF-02", nombre: "Plan Dos" }),
    ]);
    const user = userEvent.setup();
    renderPage();
    await waitFor(() => expect(screen.getByText("OF-01")).toBeInTheDocument());
    await user.type(screen.getByLabelText("Buscar oferta"), "Dos");
    expect(screen.queryByText("OF-01")).not.toBeInTheDocument();
    expect(screen.getByText("OF-02")).toBeInTheDocument();
  });

  describe("crear oferta", () => {
    it("crea una oferta nueva y cierra el modal", async () => {
      mockCreateOffer.mockResolvedValue(makeOffer({ codigo: "OF-99" }));
      const user = userEvent.setup();
      renderPage();
      await waitFor(() => expect(screen.getByText("Sin registros")).toBeInTheDocument());
      await user.click(screen.getByRole("button", { name: /nueva oferta/i }));
      await user.type(screen.getByLabelText(/^codigo/i), "OF-99");
      await user.click(screen.getByRole("button", { name: /guardar/i }));
      await waitFor(() => expect(mockCreateOffer).toHaveBeenCalledWith(expect.objectContaining({ codigo: "OF-99" })));
      await waitFor(() => expect(screen.queryByText("Nueva Oferta")).not.toBeInTheDocument());
    });
  });

  describe("editar oferta", () => {
    it("precarga el formulario y guarda sin incluir el codigo", async () => {
      mockListOffers.mockResolvedValue([makeOffer()]);
      mockUpdateOffer.mockResolvedValue(makeOffer({ nombre: "Plan actualizado" }));
      const user = userEvent.setup();
      renderPage();
      await waitFor(() => expect(screen.getByText("OF-01")).toBeInTheDocument());
      await user.click(screen.getByRole("button", { name: /^editar$/i }));
      const nombreInput = screen.getByLabelText(/^nombre/i);
      const precioUnicoInput = screen.getByLabelText(/precio_unico/i);
      expect(nombreInput).toHaveValue("Plan 5G Libre 20 GB");
      expect(precioUnicoInput).not.toBeChecked();
      await user.clear(nombreInput);
      await user.type(nombreInput, "Plan actualizado");
      await user.click(precioUnicoInput);
      await user.click(screen.getByRole("button", { name: /guardar/i }));
      await waitFor(() =>
        expect(mockUpdateOffer).toHaveBeenCalledWith(
          "OF-01",
          expect.objectContaining({ nombre: "Plan actualizado", precio_unico: true }),
        ),
      );
      const [, payload] = mockUpdateOffer.mock.calls[0] as [string, Record<string, unknown>];
      expect(payload).not.toHaveProperty("codigo");
    });
  });

  describe("eliminar oferta", () => {
    it("no elimina si confirm() = false", async () => {
      vi.stubGlobal("confirm", vi.fn().mockReturnValue(false));
      mockListOffers.mockResolvedValue([makeOffer()]);
      const user = userEvent.setup();
      renderPage();
      await waitFor(() => expect(screen.getByText("OF-01")).toBeInTheDocument());
      await user.click(screen.getByRole("button", { name: /^eliminar$/i }));
      expect(mockDeleteOffer).not.toHaveBeenCalled();
    });

    it("elimina la oferta cuando se confirma", async () => {
      mockListOffers.mockResolvedValue([makeOffer()]);
      mockDeleteOffer.mockResolvedValue(undefined);
      const user = userEvent.setup();
      renderPage();
      await waitFor(() => expect(screen.getByText("OF-01")).toBeInTheDocument());
      await user.click(screen.getByRole("button", { name: /^eliminar$/i }));
      await waitFor(() => expect(mockDeleteOffer).toHaveBeenCalledWith("OF-01"));
      await waitFor(() => expect(screen.getByText("Sin registros")).toBeInTheDocument());
    });
  });

  describe("lightbox de imagen", () => {
    it("abre y cierra la vista previa al hacer doble click en la imagen", async () => {
      mockListOffers.mockResolvedValue([makeOffer({ url_archivo: "https://example.com/plan.png" })]);
      const user = userEvent.setup();
      renderPage();
      await waitFor(() => expect(screen.getByText("OF-01")).toBeInTheDocument());
      await user.dblClick(screen.getByAltText("OF-01"));
      expect(screen.getByRole("button", { name: /cerrar vista previa/i })).toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: /cerrar vista previa/i }));
      expect(screen.queryByRole("button", { name: /cerrar vista previa/i })).not.toBeInTheDocument();
    });
  });
});
