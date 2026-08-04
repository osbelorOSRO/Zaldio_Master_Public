import React, { Suspense, useState } from "react";
import { Table2 } from "lucide-react";
import { TableDrawer } from "./TableDrawer";
import type { LeadsResult } from "@/services/estadisticas.service";

const CANAL_LABELS: Record<string, string> = {
  WHATSAPP: "WhatsApp",
  MARKETPLACE: "Marketplace",
  FANPAGE: "Fanpage",
  INSTAGRAM: "Instagram",
};

interface Props { leads: LeadsResult | null; loading: boolean }

type CanalChartPoint = { name: string; Leads: number };

const CanalChart = React.lazy(async () => {
  const { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } = await import("recharts");

  return {
    default: ({ data }: { data: CanalChartPoint[] }) => (
      <ResponsiveContainer width="100%" height={180}>
        <BarChart data={data} layout="vertical" margin={{ left: 8, right: 16 }}>
          <XAxis type="number" tick={{ fontSize: 11, fill: "rgb(var(--muted-foreground))" }} />
          <YAxis type="category" dataKey="name" tick={{ fontSize: 11, fill: "rgb(var(--muted-foreground))" }} width={90} />
          <Tooltip
            contentStyle={{ background: "rgb(var(--card))", border: "1px solid rgb(var(--border))", borderRadius: 8 }}
            labelStyle={{ color: "rgb(var(--foreground))" }}
            itemStyle={{ color: "rgb(var(--foreground))" }}
          />
          <Bar dataKey="Leads" fill="#F97316" radius={[0, 4, 4, 0]}>
            {data.map((d, i) => <Cell key={d.name} fill={i === 0 ? "#F97316" : "#FB923C"} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    ),
  };
});

export const CanalPanel: React.FC<Props> = ({ leads, loading }) => {
  const [drawer, setDrawer] = useState(false);

  const data = (leads?.by_channel ?? []).map((c) => ({
    name: CANAL_LABELS[c.canal] ?? c.canal,
    Leads: c.count,
  }));

  const tableRows = (leads?.by_channel ?? []).map((c) => ({
    Canal: CANAL_LABELS[c.canal] ?? c.canal,
    Leads: c.count,
  }));

  return (
    <div className="rounded-xl border border-border bg-card p-4 flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs text-muted-foreground">Caracterización</p>
          <h3 className="text-base font-semibold text-foreground">Leads por canal</h3>
        </div>
        <button type="button" onClick={() => setDrawer(true)} className="text-muted-foreground hover:text-foreground" title="Ver tabla" aria-label="Ver tabla">
          <Table2 className="h-4 w-4" />
        </button>
      </div>

      {loading && <p className="text-sm text-muted-foreground py-8 text-center">Cargando...</p>}

      {!loading && data.length === 0 && (
        <p className="text-sm text-muted-foreground py-8 text-center">Sin datos en el período</p>
      )}

      {!loading && data.length > 0 && (
        <Suspense fallback={<p className="text-sm text-muted-foreground py-8 text-center">Cargando gráfico...</p>}>
          <CanalChart data={data} />
        </Suspense>
      )}

      <TableDrawer
        title="Leads por canal"
        open={drawer}
        onClose={() => setDrawer(false)}
        columns={["Canal", "Leads"]}
        rows={tableRows}
      />
    </div>
  );
};
