import { ExternalLink, Loader2, Megaphone } from "lucide-react";
import type { LeadRow } from "@/services/leads.service";
import { CANAL_LABELS, FLOW_LABELS, RESULT_COLORS, tdCls, thCls, type ColKey } from "../constants";
import { displayName, relativeTime, stageLabel } from "../utils";

interface Props {
  items: LeadRow[];
  loading: boolean;
  vis: (key: ColKey) => boolean;
  onViewThread: (sessionId: string) => void;
}

export function LeadsTable({ items, loading, vis, onViewThread }: Props) {
  return (
    <div className="overflow-x-auto">
      {loading ? (
        <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
          <Loader2 size={16} className="animate-spin" /> Cargando leads...
        </div>
      ) : items.length === 0 ? (
        <div className="py-16 text-center text-sm text-muted-foreground">
          No hay leads con los filtros actuales.
        </div>
      ) : (
        <table className="w-full border-collapse">
          <thead>
            <tr className="border-b border-border bg-muted/40">
              {vis("nombre")    && <th className={thCls}>Nombre</th>}
              {vis("canal")     && <th className={thCls}>Canal</th>}
              {vis("telefono")  && <th className={thCls}>Teléfono</th>}
              {vis("rut")       && <th className={thCls}>RUT</th>}
              {vis("resultado") && <th className={thCls}>Resultado</th>}
              {vis("stage")     && <th className={thCls}>Stage</th>}
              {vis("flow")      && <th className={thCls}>Flujo</th>}
              {vis("modo")      && <th className={thCls}>Modo</th>}
              {vis("status")    && <th className={thCls}>Estado</th>}
              {vis("plan")      && <th className={thCls}>Plan</th>}
              {vis("lifecycle") && <th className={thCls}>Lifecycle</th>}
              {vis("score")     && <th className={thCls}>Score</th>}
              {vis("actividad") && <th className={thCls}>Actividad</th>}
              <th className={thCls + " text-right"}>Hilo</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {items.map((row) => {
              const resultCls = row.lead_result ? (RESULT_COLORS[row.lead_result] ?? "text-muted-foreground border-border") : "text-muted-foreground border-border";
              return (
                <tr key={row.session_id} className="transition-colors hover:bg-muted/30">
                  {vis("nombre") && (
                    <td className={tdCls}>
                      <p className="font-semibold text-foreground">{displayName(row)}</p>
                      <p className="text-xs text-muted-foreground">{row.actor_external_id.slice(0, 24)}</p>
                    </td>
                  )}
                  {vis("canal") && (
                    <td className={tdCls}>
                      <div className="flex items-center gap-1.5">
                        <span className="rounded-md border border-border bg-muted px-2 py-0.5 text-xs text-muted-foreground whitespace-nowrap">
                          {CANAL_LABELS[row.canal] ?? row.canal}
                        </span>
                        {row.tiene_anuncio && (
                          <Megaphone className="h-3.5 w-3.5 shrink-0 text-primary" aria-label="Lead con anuncio" />
                        )}
                      </div>
                      {row.tiene_anuncio && row.anuncio_titulo && (
                        <p className="mt-0.5 max-w-[180px] truncate text-[10px] text-muted-foreground" title={row.anuncio_titulo}>
                          {row.anuncio_titulo}
                        </p>
                      )}
                    </td>
                  )}
                  {vis("telefono") && (
                    <td className={tdCls + " font-mono text-xs text-muted-foreground"}>
                      {row.phone || "—"}
                    </td>
                  )}
                  {vis("rut") && (
                    <td className={tdCls + " font-mono text-xs text-muted-foreground"}>
                      {row.rut || "—"}
                    </td>
                  )}
                  {vis("resultado") && (
                    <td className={tdCls}>
                      <span className={`inline-flex items-center rounded border px-2 py-0.5 text-xs font-medium ${resultCls}`}>
                        {row.lead_result ?? "—"}
                      </span>
                    </td>
                  )}
                  {vis("stage") && (
                    <td className={tdCls}>
                      <span className="rounded-md border border-border bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                        {stageLabel(row.thread_stage)}
                      </span>
                    </td>
                  )}
                  {vis("flow") && (
                    <td className={tdCls + " text-xs text-muted-foreground"}>
                      {row.thread_flow ? (FLOW_LABELS[row.thread_flow] ?? row.thread_flow) : "—"}
                    </td>
                  )}
                  {vis("modo") && (
                    <td className={tdCls + " text-xs text-muted-foreground"}>{row.attention_mode}</td>
                  )}
                  {vis("status") && (
                    <td className={tdCls + " text-xs text-muted-foreground"}>{row.thread_status}</td>
                  )}
                  {vis("plan") && (
                    <td className={tdCls + " text-xs text-muted-foreground"}>
                      {row.plan_contracted || "—"}
                    </td>
                  )}
                  {vis("lifecycle") && (
                    <td className={tdCls + " text-xs text-muted-foreground"}>{row.actor_lifecycle || "—"}</td>
                  )}
                  {vis("score") && (
                    <td className={tdCls + " text-xs text-muted-foreground"}>{row.actor_score ?? "—"}</td>
                  )}
                  {vis("actividad") && (
                    <td className={tdCls + " whitespace-nowrap text-xs text-muted-foreground"}>
                      {relativeTime(row.last_message_at)}
                    </td>
                  )}
                  <td className={tdCls}>
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => onViewThread(row.session_id)}
                        className="inline-flex h-7 items-center gap-1 rounded-md border border-border bg-secondary px-2.5 text-xs font-medium text-foreground transition hover:bg-card"
                      >
                        <ExternalLink size={11} />
                        Ver
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </div>
  );
}
