import React from "react";
import type { VentasResult } from "@/services/estadisticas.service";

interface Props { ventas: VentasResult | null; loading: boolean }

export const VentasKpisPanel: React.FC<Props> = ({ ventas, loading }) => {
  const total = ventas?.total ?? 0;
  const viaThread = ventas?.via_thread ?? 0;
  const actorsBought = ventas?.actors_bought ?? 0;
  const actorsTotal = ventas?.actors_total ?? 0;
  const viaThreadPct = total > 0 ? Math.round((viaThread / total) * 100) : 0;
  const actorsPct = actorsTotal > 0 ? Math.round((actorsBought / actorsTotal) * 100) : 0;

  const items = [
    {
      label: "Ventas comisionables",
      value: loading ? "—" : total.toLocaleString(),
      sub: "total del período",
    },
    {
      label: "Vía thread",
      value: loading ? "—" : viaThread.toLocaleString(),
      sub: loading ? "" : `${viaThreadPct}% del total`,
    },
    {
      label: "Clientes convertidos",
      value: loading ? "—" : `${actorsPct}%`,
      sub: loading ? "" : `${actorsBought} de ${actorsTotal} actores`,
    },
  ];

  return (
    <div className="flex flex-col gap-3">
      {items.map(({ label, value, sub }) => (
        <div key={label} className="rounded-xl border border-border bg-card p-4 flex-1">
          <p className="text-xs text-muted-foreground mb-1">{label}</p>
          <p className="text-2xl font-bold text-foreground">{value}</p>
          {sub && <p className="mt-1 text-xs text-muted-foreground">{sub}</p>}
        </div>
      ))}
    </div>
  );
};
