import apiClient, { getErrorMessage } from "@/lib/apiClient";
import { env } from "@/lib/env";

const BASE = `${env.apiUrl}/api/panel`;

export interface LeadRow {
  session_id: string;
  actor_external_id: string;
  object_type: string;
  thread_status: string;
  attention_mode: string;
  thread_stage: string;
  thread_flow: string | null;
  last_message_at: string | null;
  opened_at: string;
  closed_at: string | null;
  created_at: string;
  display_name: string | null;
  phone: string | null;
  rut: string | null;
  first_name: string | null;
  last_name: string | null;
  lead_result: string | null;
  lead_type: string | null;
  age_range: string | null;
  lead_sex: string | null;
  customer_type: string | null;
  purchase_intent: string | null;
  plan_contracted: string | null;
  sale_type: string | null;
  loss_reason: string | null;
  verbalization_tags: string[] | null;
  actor_score: string | null;
  actor_lifecycle: string | null;
  offers: Array<{
    codigo: string;
    nombre_plan: string;
    precio_base: string;
    decision: string;
  }> | null;
  // Trazabilidad (vista lead_trazabilidad): canal normalizado + anuncio + venta.
  canal: string;
  tiene_anuncio: boolean;
  anuncio_titulo: string | null;
  tiene_venta: boolean;
}

export interface LeadsResponse {
  items: LeadRow[];
  total: number;
}

export interface PipelineStage {
  stage: string;
  count: number;
  leads: LeadRow[];
}

export interface PipelineResponse {
  stage_order: string[];
  stages: PipelineStage[];
  total: number;
}

export interface LeadsFilter {
  dateFrom?: string;
  dateTo?: string;
  status?: string;
  mode?: string;
  stage?: string;
  flow?: string;
  leadResult?: string;
  ageRange?: string;
  sex?: string;
  lifecycle?: string;
  canal?: string;
  anuncio?: string;
  limit?: number;
  offset?: number;
}

export interface PipelineFilter {
  dateFrom?: string;
  dateTo?: string;
  flow?: string;
  status?: string;
  mode?: string;
  leadResult?: string;
}

export async function getLeads(filters: LeadsFilter = {}): Promise<LeadsResponse> {
  const params = new URLSearchParams();
  if (filters.dateFrom) params.set("dateFrom", filters.dateFrom);
  if (filters.dateTo) params.set("dateTo", filters.dateTo);
  if (filters.status) params.set("status", filters.status);
  if (filters.mode) params.set("mode", filters.mode);
  if (filters.stage) params.set("stage", filters.stage);
  if (filters.flow !== undefined && filters.flow !== "") params.set("flow", filters.flow);
  if (filters.leadResult) params.set("leadResult", filters.leadResult);
  if (filters.ageRange) params.set("ageRange", filters.ageRange);
  if (filters.sex) params.set("sex", filters.sex);
  if (filters.lifecycle) params.set("lifecycle", filters.lifecycle);
  if (filters.canal) params.set("canal", filters.canal);
  if (filters.anuncio) params.set("anuncio", filters.anuncio);
  if (filters.limit != null) params.set("limit", String(filters.limit));
  if (filters.offset != null) params.set("offset", String(filters.offset));

  try {
    const response = await apiClient.get<LeadsResponse>(`${BASE}/leads?${params}`);
    return response.data;
  } catch (error) {
    throw new Error(getErrorMessage(error, "No se pudieron cargar los leads"));
  }
}

export async function getPipeline(filters: PipelineFilter = {}): Promise<PipelineResponse> {
  const params = new URLSearchParams();
  if (filters.dateFrom) params.set("dateFrom", filters.dateFrom);
  if (filters.dateTo) params.set("dateTo", filters.dateTo);
  if (filters.flow !== undefined && filters.flow !== "") params.set("flow", filters.flow);
  if (filters.status) params.set("status", filters.status);
  if (filters.mode) params.set("mode", filters.mode);
  if (filters.leadResult) params.set("leadResult", filters.leadResult);

  try {
    const response = await apiClient.get<PipelineResponse>(`${BASE}/pipeline?${params}`);
    return response.data;
  } catch (error) {
    throw new Error(getErrorMessage(error, "No se pudo cargar el pipeline"));
  }
}
