export type StageTemplate = {
  id: string;
  stage_actual: string;
  posicion: number | null;
  posibles_match: string;
  es_fallback: boolean;
  procesa_datos: boolean;
  dato_esperado: string | null;
  nuevo_stage: string;
  tipo_respuesta: string;
  activo: boolean;
  stage_route: string | null;
  modo_default: string | null;
  factible: boolean | null;
  decision: string | null;
  accion: string | null;
  thread_flow: string | null;
  flow_order: number | null;
  created_at: string;
  updated_at: string;
};

export type CreateStageTemplateInput = {
  stage_actual: string;
  posicion?: number | null;
  posibles_match: string;
  es_fallback?: boolean;
  procesa_datos?: boolean;
  dato_esperado?: string | null;
  nuevo_stage: string;
  tipo_respuesta: string;
  activo?: boolean;
  stage_route?: string | null;
  modo_default?: string | null;
  factible?: boolean | null;
  decision?: string | null;
  accion?: string | null;
  thread_flow?: string | null;
  flow_order?: number | null;
};

export type UpdateStageTemplateInput = Partial<CreateStageTemplateInput>;

export const ACCION_OPTIONS = ['enviar', 'delegar', 'negociar', 'rechazar', 'avanzar'] as const;
export const DECISION_OPTIONS = ['offer', 'scraper', 'handoff', 'reiniciar'] as const;
export const MODO_DEFAULT_OPTIONS = ['alta', 'portabilidad_postpago', 'habilitacion'] as const;
// Legacy (N8N-era) + los propios de SIMPLIFICA (2026-08-01, Frente 1-B del
// alcance "salida de N8N, datos de contacto y análisis de lead" — ver
// Zaldio_Master/simplifica/alcance_salida_n8n_contacto_lead_v1.md). Los
// legacy se mantienen sin cambios; los de SIMPLIFICA son su propio
// vocabulario cerrado real (los 8 flowId publicados + equipo_mencion, el
// único RecurringTopicID transversal que no coincide con un flowId — los
// otros 4 topics ya están cubiertos por sus propios flowId). Disponibles
// para asignar manualmente a filas de stage_templates vía el panel admin —
// el mapeo automático etapa→thread_flow para estos valores queda
// pendiente de diseño técnico, no se inventa acá.
export const THREAD_FLOW_OPTIONS = [
  'offers_first',
  'precheck_first',
  'handoff_human',
  'portabilidad_postpago',
  'portabilidad_prepago',
  'linea_nueva',
  'salto_prepago',
  'chip_activacion',
  'cambio_plan',
  'quejas_reclamos',
  'reimpresion_chip',
  'equipo_mencion',
] as const;
