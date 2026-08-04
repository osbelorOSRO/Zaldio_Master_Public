import { THREAD_FLOW_OPTIONS } from "@/types/stageTemplates";

export const PAGE_SIZE = 50;

// ── Column config ─────────────────────────────────────────────────────────────

export const COLUMNS = [
  { key: "nombre",     label: "Nombre",           locked: true  },
  { key: "canal",      label: "Canal",            locked: false },
  { key: "telefono",   label: "Teléfono",         locked: false },
  { key: "rut",        label: "RUT",              locked: false },
  { key: "resultado",  label: "Resultado lead",   locked: true  },
  { key: "stage",      label: "Stage",            locked: false },
  { key: "flow",       label: "Flujo",            locked: false },
  { key: "modo",       label: "Modo",             locked: false },
  { key: "status",     label: "Estado hilo",      locked: false },
  { key: "plan",       label: "Plan contratado",  locked: false },
  { key: "lifecycle",  label: "Lifecycle",        locked: false },
  { key: "score",      label: "Score",            locked: false },
  { key: "actividad",  label: "Actividad",        locked: false },
] as const;
export type ColKey = (typeof COLUMNS)[number]["key"];

export const DEFAULT_VISIBLE: Record<ColKey, boolean> = {
  nombre: true, canal: true, telefono: true, rut: false,
  resultado: true, stage: true, flow: true, modo: true,
  status: false, plan: true, lifecycle: false, score: false, actividad: true,
};

// Etiquetas de canal (vista lead_trazabilidad). Fuente única: mismos valores en todas las superficies.
export const CANAL_LABELS: Record<string, string> = {
  WHATSAPP: "WhatsApp",
  MARKETPLACE: "Marketplace",
  FANPAGE: "Fanpage",
  INSTAGRAM: "Instagram",
};
export const COL_VIS_STORE = "leads_col_visibility_v1";

export const RESULT_COLORS: Record<string, string> = {
  EN_PROCESO: "text-foreground border-border bg-muted",
  GANADO:     "text-foreground border-border bg-muted",
  PERDIDO:    "text-foreground border-border bg-muted",
};

export type ThreadFlow = (typeof THREAD_FLOW_OPTIONS)[number];
export type LeadFlowFilterValue = "null" | ThreadFlow;

type FlowOption = {
  key: LeadFlowFilterValue;
  label: string;
  tableLabel: string;
  description: string;
};

export const FLOW_OPTIONS = [
  { key: "null",                  label: "Sin clasificar",        tableLabel: "Sin clasificar",        description: "Inicio sin flujo definido" },
  { key: "portabilidad_postpago", label: "Portabilidad postpago", tableLabel: "Portabilidad postpago", description: "Portabilidad con plan" },
  { key: "portabilidad_prepago",  label: "Portabilidad prepago",  tableLabel: "Portabilidad prepago",  description: "Portabilidad prepago" },
  { key: "linea_nueva",           label: "Línea nueva",           tableLabel: "Línea nueva",           description: "Contratación sin número propio" },
  { key: "salto_prepago",         label: "Salto prepago",         tableLabel: "Salto prepago",         description: "Prepago Movistar a plan" },
  { key: "chip_activacion",       label: "Activación chip",       tableLabel: "Activación chip",       description: "Activación de chip prepago" },
  { key: "cambio_plan",           label: "Cambio de plan",        tableLabel: "Cambio de plan",        description: "Gestión de cambio de plan" },
  { key: "quejas_reclamos",       label: "Quejas y reclamos",     tableLabel: "Quejas y reclamos",     description: "Consulta o reclamo comercial" },
  { key: "reimpresion_chip",      label: "Reimpresión chip",      tableLabel: "Reimpresión chip",      description: "Reposición de chip" },
  { key: "equipo_mencion",        label: "Equipo mencionado",     tableLabel: "Equipo mencionado",     description: "Tema transversal de equipo" },
  { key: "offers_first",          label: "Offers First",          tableLabel: "Offers",                description: "Pasaron por intención de oferta" },
  { key: "precheck_first",        label: "Precheck First",        tableLabel: "Precheck",              description: "Pasaron por requisitos" },
  { key: "handoff_human",         label: "Delegación Humana",     tableLabel: "Humano",                description: "Derivados directamente a humano" },
] as const satisfies readonly FlowOption[];

export const FLOW_LABELS: Record<string, string> = FLOW_OPTIONS.reduce<Record<string, string>>((acc, flow) => {
  if (flow.key !== "null") acc[flow.key] = flow.tableLabel;
  return acc;
}, {});

// ── Classes ───────────────────────────────────────────────────────────────────

export const inputCls = "h-9 w-full rounded-md border border-border bg-input px-3 text-sm text-foreground outline-none placeholder:text-muted-foreground focus:border-border transition";
export const selectCls = "h-9 w-full rounded-md border border-border bg-input px-2 text-sm text-foreground outline-none focus:border-border transition";
export const thCls = "px-4 py-2.5 text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground whitespace-nowrap";
export const tdCls = "px-4 py-3 text-sm";
