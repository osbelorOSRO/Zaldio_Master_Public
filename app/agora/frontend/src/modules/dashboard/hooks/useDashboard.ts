import { useState, useEffect, useCallback } from "react";
import {
  getFunnel, getLeads, getVentas, getSemanal, getDisponibilidad, getCanales,
  getAnuncios, getAgentes,
  type DashFilters, type FunnelResult, type LeadsResult,
  type VentasResult, type SemanalRow, type AvailabilityResult,
  type AnunciosResult, type AgentesResult,
} from "@/services/estadisticas.service";

function localDate(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function defaultRange() {
  const now = new Date();
  const from = new Date(now.getFullYear(), now.getMonth(), 1);
  const to   = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  return {
    from: `${localDate(from)}T00:00:00.000Z`,
    to:   `${localDate(to)}T23:59:59.000Z`,
  };
}

export type DashState = {
  funnel: FunnelResult | null;
  leads: LeadsResult | null;
  ventas: VentasResult | null;
  semanal: SemanalRow[];
  disponibilidad: AvailabilityResult | null;
  canales: string[];
  anuncios: AnunciosResult | null;
  agentes: AgentesResult | null;
  loading: boolean;
  error: string | null;
};

export function useDashboard() {
  const { from: defaultFrom, to: defaultTo } = defaultRange();

  const [filters, setFilters] = useState<DashFilters>({
    from: defaultFrom,
    to: defaultTo,
  });

  const [draft, setDraft] = useState<DashFilters>(filters);

  const [data, setData] = useState<DashState>({
    funnel: null, leads: null, ventas: null,
    semanal: [], disponibilidad: null, canales: [],
    anuncios: null, agentes: null,
    loading: true, error: null,
  });

  const load = useCallback(async (f: DashFilters) => {
    setData((d) => ({ ...d, loading: true, error: null }));
    try {
      const [funnel, leads, ventas, semanal, disponibilidad, canalesRaw, anuncios, agentes] = await Promise.all([
        getFunnel(f),
        getLeads(f),
        getVentas(f),
        getSemanal(f),
        getDisponibilidad(f),
        getCanales({ from: f.from, to: f.to }),
        getAnuncios(f),
        getAgentes(f),
      ]);
      setData({
        funnel, leads, ventas, semanal, disponibilidad, anuncios, agentes,
        canales: canalesRaw.map((c) => c.canal),
        loading: false, error: null,
      });
    } catch (e: unknown) {
      setData((d) => ({ ...d, loading: false, error: e instanceof Error ? e.message : "Error cargando datos" }));
    }
  }, []);

  useEffect(() => { load(filters); }, [filters, load]);

  const apply = useCallback(() => {
    setFilters(draft);
  }, [draft]);

  return { filters, draft, setDraft, apply, data };
}
