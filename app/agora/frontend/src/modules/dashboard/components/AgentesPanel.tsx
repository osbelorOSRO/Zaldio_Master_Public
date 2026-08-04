import React from "react";
import { Users } from "lucide-react";
import type { AgentesResult, AgenteRow } from "@/services/estadisticas.service";

interface Props { agentes: AgentesResult | null; loading: boolean }

function Ranking({ title, rows }: { title: string; rows: AgenteRow[] }) {
  return (
    <div className="flex-1 flex flex-col gap-2">
      <p className="text-xs text-muted-foreground">{title}</p>
      {rows.length === 0 && (
        <p className="text-sm text-muted-foreground py-2">Sin datos en el período</p>
      )}
      {rows.slice(0, 5).map((r, i) => (
        <div key={r.user_id ?? i} className="flex items-center justify-between text-sm">
          <span className="text-foreground">{r.nombre ?? "Sin asignar"}</span>
          <span className="font-medium text-foreground">{r.count}</span>
        </div>
      ))}
    </div>
  );
}

export const AgentesPanel: React.FC<Props> = ({ agentes, loading }) => {
  return (
    <div className="rounded-xl border border-border bg-card p-4 flex flex-col gap-4">
      <div className="flex items-center gap-2">
        <Users className="h-4 w-4 text-muted-foreground" />
        <div>
          <p className="text-xs text-muted-foreground">Trazabilidad por agente</p>
          <h3 className="text-base font-semibold text-foreground">Ventas y leads atendidos</h3>
        </div>
      </div>

      {loading ? (
        <p className="text-sm text-muted-foreground py-8 text-center">Cargando...</p>
      ) : (
        <div className="flex gap-6">
          <Ranking title="Ventas por vendedor" rows={agentes?.ventas_por_vendedor ?? []} />
          <Ranking title="Leads atendidos por agente" rows={agentes?.leads_por_agente ?? []} />
        </div>
      )}
    </div>
  );
};
