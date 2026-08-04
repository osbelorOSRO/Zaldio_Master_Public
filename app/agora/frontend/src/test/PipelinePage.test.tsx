import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi, beforeEach } from "vitest";
import PipelinePage from "@/modules/tenant/settings/leads/PipelinePage";

const mockGetPipeline = vi.fn();

vi.mock("@/services/leads.service", () => ({
  getPipeline: (...args: unknown[]) => mockGetPipeline(...args),
}));

vi.mock("@/services/socket", () => ({
  connectSocket: vi.fn(),
  offMetaInboxThreadUpsert: vi.fn(),
  onMetaInboxThreadUpsert: vi.fn(),
}));

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: 0, staleTime: 0 } } });
  return render(
    <MemoryRouter>
      <QueryClientProvider client={qc}>
        <PipelinePage />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mockGetPipeline.mockResolvedValue({ stage_order: [], stages: [], total: 0 });
});

describe("PipelinePage", () => {
  it("muestra tabs legacy y SIMPLIFICA conviviendo", async () => {
    renderPage();

    expect(screen.getByRole("button", { name: /Offers First/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Delegación Humana/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Portabilidad postpago/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Línea nueva/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Reimpresión chip/i })).toBeInTheDocument();

    const tabs = within(screen.getByText("Sin clasificar").closest("div")!).getAllByRole("button");
    expect(tabs.slice(-3).map((button) => button.textContent)).toEqual([
      "Offers FirstPasaron por intención de oferta",
      "Precheck FirstPasaron por requisitos",
      "Delegación HumanaDerivados directamente a humano",
    ]);

    await waitFor(() =>
      expect(mockGetPipeline).toHaveBeenCalledWith(expect.objectContaining({ flow: "portabilidad_postpago" })),
    );
  });

  it("consulta el pipeline con el thread_flow SIMPLIFICA seleccionado", async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole("button", { name: /Línea nueva/i }));

    await waitFor(() =>
      expect(mockGetPipeline).toHaveBeenCalledWith(expect.objectContaining({ flow: "linea_nueva" })),
    );
  });
});
