import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useDashboard } from "@/modules/dashboard/hooks/useDashboard";
import {
  getAgentes,
  getAnuncios,
  getCanales,
  getDisponibilidad,
  getFunnel,
  getLeads,
  getSemanal,
  getVentas,
} from "@/services/estadisticas.service";

vi.mock("@/services/estadisticas.service", () => ({
  getFunnel: vi.fn().mockResolvedValue({ total_threads: 0 }),
  getLeads: vi.fn().mockResolvedValue({ pyramid: [], by_channel: [], lost_by_stage: [] }),
  getVentas: vi.fn().mockResolvedValue({
    total: 0,
    via_thread: 0,
    actors_bought: 0,
    actors_total: 0,
    by_modality: [],
  }),
  getSemanal: vi.fn().mockResolvedValue([]),
  getDisponibilidad: vi.fn().mockResolvedValue({
    simplifica: { ok: 0, fail: 0, total: 0, ok_pct: 0 },
    precheck: { ok: 0, fail: 0, total: 0, ok_pct: 0 },
  }),
  getCanales: vi.fn().mockResolvedValue([]),
  getAnuncios: vi.fn().mockResolvedValue({
    total_anuncios: 0,
    total_conversaciones_con_anuncio: 0,
    by_channel: [],
  }),
  getAgentes: vi.fn().mockResolvedValue({
    ventas_por_vendedor: [],
    leads_por_agente: [],
  }),
}));

const statsCalls = [
  getFunnel,
  getLeads,
  getVentas,
  getSemanal,
  getDisponibilidad,
  getCanales,
  getAnuncios,
  getAgentes,
] as const;

describe("useDashboard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("apply cambia filtros y ejecuta una sola tanda de consultas", async () => {
    const { result } = renderHook(() => useDashboard());

    await waitFor(() => {
      expect(getFunnel).toHaveBeenCalledTimes(1);
    });

    act(() => {
      result.current.setDraft({
        ...result.current.draft,
        canal: "MARKETPLACE",
        sex: "MASCULINO",
        age_range: "RANGO_25_34",
      });
    });

    act(() => {
      result.current.apply();
    });

    await waitFor(() => {
      expect(getFunnel).toHaveBeenCalledTimes(2);
    });

    for (const fn of statsCalls) {
      expect(fn).toHaveBeenCalledTimes(2);
    }

    expect(getFunnel).toHaveBeenLastCalledWith(
      expect.objectContaining({
        canal: "MARKETPLACE",
        sex: "MASCULINO",
        age_range: "RANGO_25_34",
      }),
    );
  });
});
