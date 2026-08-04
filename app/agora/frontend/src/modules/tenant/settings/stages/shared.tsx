import type { CreateStageTemplateInput, StageTemplate } from "@/types/stageTemplates";

export const EMPTY_FORM: CreateStageTemplateInput = {
  stage_actual: "",
  posicion: null,
  posibles_match: "",
  es_fallback: false,
  procesa_datos: false,
  dato_esperado: null,
  nuevo_stage: "",
  tipo_respuesta: "",
  activo: true,
  stage_route: null,
  modo_default: null,
  factible: null,
  decision: null,
  accion: null,
  thread_flow: null,
  flow_order: null,
};

export const inp = "w-full rounded border border-border bg-input px-2 py-1 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none";
export const lbl = "block text-[10px] font-medium uppercase tracking-[0.18em] text-muted-foreground mb-0.5";

export const COLUMNS = [
  { key: "id",             label: "ID",             locked: false },
  { key: "stage_actual",   label: "stage_actual",   locked: true },
  { key: "pos",            label: "pos",            locked: false },
  { key: "thread_flow",    label: "thread_flow",    locked: false },
  { key: "flow_order",     label: "flow_order",     locked: false },
  { key: "nuevo_stage",    label: "nuevo_stage",    locked: false },
  { key: "decision",       label: "decision",       locked: false },
  { key: "accion",         label: "accion",         locked: false },
  { key: "modo",           label: "modo",           locked: false },
  { key: "stage_route",    label: "stage_route",    locked: false },
  { key: "dato_esperado",  label: "dato_esperado",  locked: false },
  { key: "factible",       label: "factible",       locked: false },
  { key: "activo",         label: "activo",         locked: false },
  { key: "fallback",       label: "fallback",       locked: false },
  { key: "proc_datos",     label: "proc_datos",     locked: false },
  { key: "posibles_match", label: "posibles_match", locked: false },
  { key: "tipo_respuesta", label: "tipo_respuesta", locked: false },
  { key: "acciones",       label: "Acciones",       locked: true },
] as const;
export type ColKey = (typeof COLUMNS)[number]["key"];

export const DEFAULT_COLS: Record<ColKey, boolean> = {
  id: false, stage_actual: true, pos: true,
  thread_flow: true, flow_order: true,
  nuevo_stage: true, decision: true, accion: true,
  modo: false, stage_route: false, dato_esperado: false,
  factible: true, activo: true, fallback: false,
  proc_datos: false, posibles_match: true, tipo_respuesta: true, acciones: true,
};

export const toEditForm = (row: StageTemplate): CreateStageTemplateInput => ({
  stage_actual: row.stage_actual,
  posicion: row.posicion,
  posibles_match: row.posibles_match,
  es_fallback: row.es_fallback,
  procesa_datos: row.procesa_datos,
  dato_esperado: row.dato_esperado,
  nuevo_stage: row.nuevo_stage,
  tipo_respuesta: row.tipo_respuesta,
  activo: row.activo,
  stage_route: row.stage_route,
  modo_default: row.modo_default,
  factible: row.factible,
  decision: row.decision,
  accion: row.accion,
  thread_flow: row.thread_flow,
  flow_order: row.flow_order,
});

export const badge = (val: string | null | boolean | undefined) => {
  if (val === null || val === undefined || val === "") return <span className="text-muted-foreground">—</span>;
  const str = String(val);
  return <span className="rounded px-1.5 py-0.5 text-[10px] font-bold text-foreground bg-muted">{str}</span>;
};
