import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ChevronDown, ChevronRight, ExternalLink, Loader2,
} from "lucide-react";
import {
  getPipeline,
  type LeadRow,
  type PipelineFilter,
  type PipelineStage,
} from "@/services/leads.service";
import { FLOW_OPTIONS } from "./constants";
import {
  connectSocket,
  offMetaInboxThreadUpsert,
  onMetaInboxThreadUpsert,
} from "@/services/socket";
import { routeTo } from "@/routing";
import { ErrorBanner } from "@/components/ErrorBanner";

// ── Config ────────────────────────────────────────────────────────────────────

type FlowKey = (typeof FLOW_OPTIONS)[number]["key"];

const pad = (n: number) => String(n).padStart(2, "0");
const fmtDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

function monthRange(): { dateFrom: string; dateTo: string } {
  const now = new Date();
  return {
    dateFrom: fmtDate(new Date(now.getFullYear(), now.getMonth(), 1)),
    dateTo:   fmtDate(new Date(now.getFullYear(), now.getMonth() + 1, 0)),
  };
}

const relativeTime = (v?: string | null) => {
  if (!v) return "—";
  const sec = Math.max(1, Math.floor((Date.now() - new Date(v).getTime()) / 1000));
  if (sec < 60) return "hace 1 min";
  const min = Math.floor(sec / 60);
  if (min < 60) return `hace ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `hace ${h} h`;
  return `hace ${Math.floor(h / 24)} d`;
};

const stageLabel = (v: string) =>
  v.split("_").map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join(" ");

const displayName = (r: LeadRow) =>
  [r.first_name, r.last_name].filter(Boolean).join(" ") || r.display_name || r.actor_external_id.slice(0, 20);

const RESULT_COLORS: Record<string, string> = {
  EN_PROCESO: "border-border bg-muted text-foreground",
  GANADO:     "border-border bg-muted text-foreground",
  PERDIDO:    "border-border bg-muted text-foreground",
};

// ── Classes ───────────────────────────────────────────────────────────────────

const selectCls = "h-9 rounded-md border border-border bg-input px-2 text-sm text-foreground outline-none focus:border-border transition";
const inputCls  = "h-9 rounded-md border border-border bg-input px-3 text-sm text-foreground outline-none focus:border-border transition";

// ── Stage Card ────────────────────────────────────────────────────────────────

function StageCard({
  stageData,
  navigate,
}: {
  stageData: PipelineStage;
  navigate: (to: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const ganados = stageData.leads.filter((r) => r.lead_result === "GANADO");

  return (
    <div className="flex-shrink-0 w-72 rounded-xl border border-border bg-card shadow-sm">
      {/* Card header */}
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="flex w-full items-center justify-between px-4 py-3 text-left"
      >
        <div>
          <p className="text-sm font-semibold text-foreground">{stageLabel(stageData.stage)}</p>
          <p className="text-xs text-muted-foreground">
            {stageData.count} lead{stageData.count !== 1 ? "s" : ""}
            {ganados.length > 0 && (
              <span className="ml-1 text-foreground">· {ganados.length} ganado{ganados.length !== 1 ? "s" : ""}</span>
            )}
          </p>
        </div>
        {expanded ? <ChevronDown size={14} className="text-muted-foreground" /> : <ChevronRight size={14} className="text-muted-foreground" />}
      </button>

      {/* Lead list */}
      {expanded && (
        <div className="border-t border-border max-h-96 overflow-y-auto divide-y divide-border">
          {stageData.leads.map((row) => {
            const resultCls = row.lead_result ? (RESULT_COLORS[row.lead_result] ?? "border-border text-muted-foreground") : "border-border text-muted-foreground";
            return (
              <div key={row.session_id} className="flex items-start justify-between gap-2 px-4 py-2.5 hover:bg-muted/30 transition">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-foreground">{displayName(row)}</p>
                  <p className="text-xs text-muted-foreground">{relativeTime(row.last_message_at)}</p>
                  {row.lead_result && (
                    <span className={`mt-0.5 inline-flex rounded border px-1.5 py-0.5 text-[10px] font-medium ${resultCls}`}>
                      {row.lead_result}
                    </span>
                  )}
                  {/* Show contracted plan for GANADO leads */}
                  {row.lead_result === "GANADO" && row.plan_contracted && (
                    <p className="mt-0.5 text-[11px] text-foreground truncate">{row.plan_contracted}</p>
                  )}
                  {/* Show offers for GANADO */}
                  {row.lead_result === "GANADO" && row.offers && row.offers.length > 0 && (
                    <div className="mt-1 space-y-0.5">
                      {row.offers.slice(0, 2).map((o) => (
                        <p key={o.codigo} className="text-[10px] text-muted-foreground truncate">
                          {o.nombre_plan} — ${o.precio_base}
                        </p>
                      ))}
                    </div>
                  )}
                </div>
                <button aria-label="Abrir conversación"
                  type="button"
                  onClick={() => navigate(routeTo.metaInboxBySession(row.session_id))}
                  className="mt-0.5 inline-flex h-6 w-6 items-center justify-center rounded border border-border text-muted-foreground transition hover:bg-muted hover:text-foreground"
                  title="Ver en inbox"
                >
                  <ExternalLink size={11} />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ── Main Component ────────────────────────────────────────────────────────────

export default function PipelinePage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const defaults = monthRange();

  const [activeFlow, setActiveFlow] = useState<FlowKey>("portabilidad_postpago");
  const [filters, setFilters]       = useState<PipelineFilter>({
    dateFrom: defaults.dateFrom,
    dateTo:   defaults.dateTo,
  });
  const [draftFilters, setDraftFilters] = useState<PipelineFilter>(filters);

  useEffect(() => {
    connectSocket();
    onMetaInboxThreadUpsert(() => {
      void qc.invalidateQueries({ queryKey: ["pipeline"] });
    });
    return () => {
      offMetaInboxThreadUpsert();
    };
  }, [qc]);

  const { data, isLoading: loading, error: loadError } = useQuery({
    queryKey: ["pipeline", filters, activeFlow],
    queryFn: () => getPipeline({ ...filters, flow: activeFlow }),
  });

  const stages = data?.stages ?? [];
  const total = data?.total ?? 0;
  const error = loadError ? (loadError instanceof Error ? loadError.message : "Error al cargar pipeline") : null;

  const applyFilters = () => setFilters(draftFilters);
  const resetFilters = () => {
    const d = { dateFrom: defaults.dateFrom, dateTo: defaults.dateTo };
    setDraftFilters(d); setFilters(d);
  };

  return (
    <div className="flex h-full flex-col space-y-5">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold text-foreground">Pipeline</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Vista de flujo por etapa — {total} lead{total !== 1 ? "s" : ""} en vista actual.
        </p>
      </div>

      <ErrorBanner message={error} />

      {/* Filters bar */}
      <div className="flex flex-wrap items-end gap-3 rounded-xl border border-border bg-card px-4 py-3">
        <div>
          <label className="mb-1 block text-xs text-muted-foreground" htmlFor="pipeline-1">Desde</label>
          <input id="pipeline-1"
            type="date"
            value={draftFilters.dateFrom ?? ""}
            onChange={(e) => setDraftFilters((f) => ({ ...f, dateFrom: e.target.value }))}
            className={inputCls}
          />
        </div>
        <div>
          <label className="mb-1 block text-xs text-muted-foreground" htmlFor="pipeline-2">Hasta</label>
          <input id="pipeline-2"
            type="date"
            value={draftFilters.dateTo ?? ""}
            onChange={(e) => setDraftFilters((f) => ({ ...f, dateTo: e.target.value }))}
            className={inputCls}
          />
        </div>
        <div>
          <label className="mb-1 block text-xs text-muted-foreground" htmlFor="pipeline-3">Estado hilo</label>
          <select id="pipeline-3"
            value={draftFilters.status ?? ""}
            onChange={(e) => setDraftFilters((f) => ({ ...f, status: e.target.value || undefined }))}
            className={selectCls}
          >
            <option value="">Todos</option>
            <option value="OPEN">OPEN</option>
            <option value="ARCHIVED">ARCHIVED</option>
            <option value="CLOSED">CLOSED</option>
          </select>
        </div>
        <div>
          <label className="mb-1 block text-xs text-muted-foreground" htmlFor="pipeline-4">Modo</label>
          <select id="pipeline-4"
            value={draftFilters.mode ?? ""}
            onChange={(e) => setDraftFilters((f) => ({ ...f, mode: e.target.value || undefined }))}
            className={selectCls}
          >
            <option value="">Todos</option>
            <option value="HUMAN">HUMAN</option>
            <option value="SYSTEM">SYSTEM</option>
            <option value="SIMPLIFICA">SIMPLIFICA</option>
          </select>
        </div>
        <div>
          <label className="mb-1 block text-xs text-muted-foreground" htmlFor="pipeline-5">Resultado lead</label>
          <select id="pipeline-5"
            value={draftFilters.leadResult ?? ""}
            onChange={(e) => setDraftFilters((f) => ({ ...f, leadResult: e.target.value || undefined }))}
            className={selectCls}
          >
            <option value="">Todos</option>
            <option value="EN_PROCESO">En proceso</option>
            <option value="GANADO">Ganado</option>
            <option value="PERDIDO">Perdido</option>
          </select>
        </div>
        <div className="flex items-end gap-2">
          <button
            type="button"
            onClick={resetFilters}
            className="h-9 rounded-md border border-border px-3 text-sm font-medium text-muted-foreground transition hover:bg-muted hover:text-foreground"
          >
            Reset
          </button>
          <button
            type="button"
            onClick={applyFilters}
            className="h-9 rounded-md bg-primary px-3 text-sm font-bold text-primary-foreground transition hover:opacity-90"
          >
            Aplicar
          </button>
        </div>
      </div>

      {/* Flow tabs */}
      <div className="flex items-center gap-1 border-b border-border overflow-x-auto pb-0">
        {FLOW_OPTIONS.map((tab) => {
          const active = activeFlow === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => { setActiveFlow(tab.key); }}
              className={`flex flex-col items-start border-b-2 px-4 py-2.5 text-left transition whitespace-nowrap ${
                active
                  ? "border-primary text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground hover:border-border"
              }`}
            >
              <span className="text-sm font-medium">{tab.label}</span>
              <span className="text-xs text-muted-foreground">{tab.description}</span>
            </button>
          );
        })}
      </div>

      {/* Stage cards — horizontal scroll */}
      {loading ? (
        <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
          <Loader2 size={16} className="animate-spin" /> Cargando pipeline...
        </div>
      ) : stages.length === 0 ? (
        <div className="py-16 text-center text-sm text-muted-foreground">
          No hay leads en este flujo con los filtros actuales.
        </div>
      ) : (
        <div className="flex gap-4 overflow-x-auto pb-4">
          {stages.map((stageData) => (
            <StageCard key={stageData.stage} stageData={stageData} navigate={navigate} />
          ))}
        </div>
      )}
    </div>
  );
}
