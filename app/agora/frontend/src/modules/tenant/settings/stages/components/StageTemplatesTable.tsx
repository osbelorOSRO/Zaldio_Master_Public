import { Pencil, Trash2 } from "lucide-react";
import type { StageTemplate } from "@/types/stageTemplates";
import { badge, type ColKey } from "../shared";

export function StageTemplatesTable({
  rows,
  loading,
  filter,
  vis,
  deleting,
  onEdit,
  onDelete,
}: {
  rows: StageTemplate[];
  loading: boolean;
  filter: string;
  vis: (key: ColKey) => boolean;
  deleting: string | null;
  onEdit: (row: StageTemplate) => void;
  onDelete: (id: string) => void;
}) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-border bg-card scrollbar-custom">
      {loading ? (
        <p className="px-4 py-8 text-xs text-muted-foreground">Cargando...</p>
      ) : (
        <table className="min-w-max w-full text-sm">
          <thead>
            <tr className="sticky top-0 z-10 border-b border-border bg-muted text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {vis("id")             && <th className="px-4 py-3 w-10">ID</th>}
              {vis("stage_actual")   && <th className="px-4 py-3">stage_actual</th>}
              {vis("pos")            && <th className="px-4 py-3 w-8">pos</th>}
              {vis("thread_flow")    && <th className="px-4 py-3">thread_flow</th>}
              {vis("flow_order")     && <th className="px-4 py-3 w-8">flow_order</th>}
              {vis("nuevo_stage")    && <th className="px-4 py-3">nuevo_stage</th>}
              {vis("decision")       && <th className="px-4 py-3">decision</th>}
              {vis("accion")         && <th className="px-4 py-3">accion</th>}
              {vis("modo")           && <th className="px-4 py-3">modo</th>}
              {vis("stage_route")    && <th className="px-4 py-3">stage_route</th>}
              {vis("dato_esperado")  && <th className="px-4 py-3">dato_esperado</th>}
              {vis("factible")       && <th className="px-4 py-3">factible</th>}
              {vis("activo")         && <th className="px-4 py-3">activo</th>}
              {vis("fallback")       && <th className="px-4 py-3">fallback</th>}
              {vis("proc_datos")     && <th className="px-4 py-3">proc_datos</th>}
              {vis("posibles_match") && <th className="px-4 py-3">posibles_match</th>}
              {vis("tipo_respuesta") && <th className="px-4 py-3">tipo_respuesta</th>}
              {vis("acciones")       && <th className="pb-2" aria-label="Acciones" />}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map((row) => (
              <tr key={row.id} className="transition hover:bg-muted/30">
                {vis("id")             && <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">{row.id}</td>}
                {vis("stage_actual")   && <td className="px-4 py-3 text-[11px] text-secondary-foreground whitespace-nowrap">{row.stage_actual}</td>}
                {vis("pos")            && <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">{row.posicion ?? "—"}</td>}
                {vis("thread_flow")    && (
                  <td className="px-4 py-3 whitespace-nowrap">
                    {row.thread_flow
                      ? <span className="rounded px-1.5 py-0.5 text-[10px] font-bold text-foreground bg-muted">{row.thread_flow}</span>
                      : <span className="text-muted-foreground">—</span>}
                  </td>
                )}
                {vis("flow_order")     && <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">{row.flow_order ?? "—"}</td>}
                {vis("nuevo_stage")    && <td className="px-4 py-3 text-[11px] text-muted-foreground whitespace-nowrap">{row.nuevo_stage}</td>}
                {vis("decision")       && <td className="px-4 py-3 whitespace-nowrap">{badge(row.decision)}</td>}
                {vis("accion")         && <td className="px-4 py-3 whitespace-nowrap">{badge(row.accion)}</td>}
                {vis("modo")           && <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">{row.modo_default ?? "—"}</td>}
                {vis("stage_route")    && <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">{row.stage_route ?? "—"}</td>}
                {vis("dato_esperado")  && <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">{row.dato_esperado ?? "—"}</td>}
                {vis("factible")       && (
                  <td className="px-4 py-3 whitespace-nowrap">
                    {row.factible === null ? <span className="text-muted-foreground">—</span>
                      : <span className={row.factible ? "text-foreground" : "text-muted-foreground"}>{String(row.factible)}</span>}
                  </td>
                )}
                {vis("activo")         && (
                  <td className="px-4 py-3 whitespace-nowrap">
                    <span className={row.activo ? "text-foreground" : "text-muted-foreground"}>{row.activo ? "sí" : "no"}</span>
                  </td>
                )}
                {vis("fallback")       && (
                  <td className="px-4 py-3 whitespace-nowrap">
                    <span className={row.es_fallback ? "text-foreground" : "text-muted-foreground"}>{row.es_fallback ? "sí" : "no"}</span>
                  </td>
                )}
                {vis("proc_datos")     && (
                  <td className="px-4 py-3 whitespace-nowrap">
                    <span className={row.procesa_datos ? "text-foreground" : "text-muted-foreground"}>{row.procesa_datos ? "sí" : "no"}</span>
                  </td>
                )}
                {vis("posibles_match") && <td className="px-4 py-3 text-[11px] text-muted-foreground max-w-[220px] truncate" title={row.posibles_match}>{row.posibles_match}</td>}
                {vis("tipo_respuesta") && <td className="px-4 py-3 text-[11px] text-muted-foreground max-w-[220px] truncate" title={row.tipo_respuesta}>{row.tipo_respuesta}</td>}
                {vis("acciones")       && (
                  <td className="px-4 py-3 flex items-center gap-2">
                    <button aria-label="Editar etapa"
                      type="button"
                      onClick={() => onEdit(row)}
                      className="text-muted-foreground hover:text-primary transition-colors"
                      title="Editar"
                    >
                      <Pencil size={13} />
                    </button>
                    <button aria-label="Eliminar etapa"
                      type="button"
                      onClick={() => onDelete(row.id)}
                      disabled={deleting === row.id}
                      className="text-muted-foreground hover:text-destructive transition-colors"
                      title="Eliminar"
                    >
                      <Trash2 size={13} />
                    </button>
                  </td>
                )}
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={18} className="py-8 text-center text-muted-foreground">
                  {filter ? `Sin resultados para "${filter}"` : "Sin registros"}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      )}
    </div>
  );
}
