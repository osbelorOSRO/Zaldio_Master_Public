import apiClient, { getErrorMessage, getErrorStatus } from "@/lib/apiClient";

const API_URL = (window as unknown as { __AGORA_RUNTIME_CONFIG__?: { apiUrl?: string } }).__AGORA_RUNTIME_CONFIG__?.apiUrl ?? "";

export type DashFilters = {
  from: string;
  to: string;
  canal?: string;
  sex?: string;
  age_range?: string;
};

function qs(f: DashFilters & Record<string, string | undefined>) {
  const p = new URLSearchParams();
  Object.entries(f).forEach(([k, v]) => { if (v) p.set(k, v); });
  return p.toString();
}

async function get<T>(path: string, f: DashFilters | Pick<DashFilters, "from" | "to">): Promise<T> {
  try {
    const response = await apiClient.get<T>(`${API_URL}${path}?${qs(f as DashFilters)}`);
    return response.data;
  } catch (error) {
    const status = getErrorStatus(error);
    throw new Error(getErrorMessage(error, status !== undefined ? `${path} ${status}` : "Error en la solicitud"));
  }
}

export type FunnelResult = {
  total_threads: number;
  responded: number;
  reached_human: number;
  won: number;
  responded_pct: number;
  reached_human_pct: number;
  won_pct: number;
  simplifica_ok_pct: number;
  precheck_ok_pct: number;
  avg_queue_wait_ms: number | null;
};

export type PyramidRow = { age_range: string; sex: string; count: number };

export type LeadsResult = {
  pyramid: PyramidRow[];
  by_channel: { canal: string; count: number }[];
  lost_by_stage: { lost_at_stage: string | null; lost_at_substage: string | null; count: number }[];
};

export type VentasResult = {
  total: number;
  via_thread: number;
  actors_bought: number;
  actors_total: number;
  by_modality: { modality: string; count: number }[];
};

export type SemanalRow = {
  semana_inicio: string;
  semana_fin: string;
  threads_distintos: number;
  mensajes_entrantes: number;
  mensajes_salientes: number;
};

export type AvailabilityResult = {
  simplifica: { ok: number; fail: number; total: number; ok_pct: number };
  precheck: { ok: number; fail: number; total: number; ok_pct: number };
};

export type AnunciosResult = {
  total_anuncios: number;
  total_conversaciones_con_anuncio: number;
  by_channel: { canal: string; anuncios: number; conversaciones: number }[];
};

export type AgenteRow = { user_id: number | null; nombre: string | null; count: number };

export type AgentesResult = {
  ventas_por_vendedor: AgenteRow[];
  leads_por_agente: AgenteRow[];
};

export const getFunnel    = (f: DashFilters) => get<FunnelResult>("/estadisticas/funnel", f);
export const getLeads     = (f: DashFilters) => get<LeadsResult>("/estadisticas/leads", f);
export const getVentas    = (f: DashFilters) => get<VentasResult>("/estadisticas/ventas", f);
export const getSemanal   = (f: DashFilters) => get<SemanalRow[]>("/estadisticas/semanal", f);
export const getDisponibilidad = (f: DashFilters) =>
  get<AvailabilityResult>("/estadisticas/disponibilidad", f);
export const getAnuncios  = (f: DashFilters) => get<AnunciosResult>("/estadisticas/anuncios", f);
export const getAgentes   = (f: DashFilters) => get<AgentesResult>("/estadisticas/agentes", f);
export const getCanales   = (f: Pick<DashFilters, "from" | "to">) =>
  get<{ canal: string }[]>("/estadisticas/canales", f);
