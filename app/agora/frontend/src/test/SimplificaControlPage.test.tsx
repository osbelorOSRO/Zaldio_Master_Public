import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import SimplificaControlPage from "@/modules/tenant/settings/integrations/SimplificaControlPage";
import type { SimplificaControlData } from "@/modules/tenant/settings/integrations/simplificaControl.service";

const mockGetSimplificaControlData = vi.fn();

vi.mock("@/modules/tenant/settings/integrations/simplificaControl.service", () => ({
  getSimplificaControlData: (...args: unknown[]) => mockGetSimplificaControlData(...args),
}));

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: 0, staleTime: 0 } } });
  return render(
    <QueryClientProvider client={qc}>
      <SimplificaControlPage />
    </QueryClientProvider>,
  );
}

const DATA: SimplificaControlData = {
  artifacts: {
    textCatalogVersion: 1,
    flowVersion: 2,
    promptVersion: 3,
    textCount: 4,
    flowCount: 5,
    promptCount: 6,
  },
  channels: [
    {
      channel: "WHATSAPP",
      simplifica_enabled: true,
      enabled_tramites: ["portabilidad_postpago"],
      activeThreads: 0,
    },
  ],
};

beforeEach(() => {
  vi.clearAllMocks();
  mockGetSimplificaControlData.mockResolvedValue(DATA);
});

describe("SimplificaControlPage", () => {
  it("muestra el estado de SIMPLIFICA por canal", async () => {
    renderPage();

    await waitFor(() => expect(screen.getByText("WHATSAPP")).toBeInTheDocument());

    expect(screen.getByText("SIMPLIFICA ON")).toBeInTheDocument();
    expect(screen.getByText("portabilidad postpago")).toBeInTheDocument();
  });
});
