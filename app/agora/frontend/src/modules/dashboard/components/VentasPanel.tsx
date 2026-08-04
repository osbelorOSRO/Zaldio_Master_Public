import React, { Suspense, useState } from "react";
import { Table2 } from "lucide-react";
import { TableDrawer } from "./TableDrawer";
import type { VentasResult } from "@/services/estadisticas.service";
import { MODALIDAD_LABELS, type ModalidadVenta } from "@/modules/tenant/settings/ventas/types/salesRecord";

const COLORS = ["#F97316", "#FB923C", "#FDBA74", "#FED7AA"];

function modalityLabel(modality: string): string {
  return MODALIDAD_LABELS[modality as ModalidadVenta] ?? modality;
}

interface Props { ventas: VentasResult | null; loading: boolean }

type VentasChartPoint = { name: string; value: number };

const VentasChart = React.lazy(async () => {
  const { PieChart, Pie, Cell, Tooltip, Legend, ResponsiveContainer } = await import("recharts");

  return {
    default: ({ data }: { data: VentasChartPoint[] }) => (
      <ResponsiveContainer width="100%" height={260}>
        <PieChart>
          <Pie data={data} cx="50%" cy="50%" innerRadius={55} outerRadius={88} dataKey="value" paddingAngle={2}>
            {data.map((d, i) => <Cell key={d.name} fill={COLORS[i % COLORS.length]} />)}
          </Pie>
          <Tooltip
            contentStyle={{ background: "rgb(var(--card))", border: "1px solid rgb(var(--border))", borderRadius: 8 }}
            labelStyle={{ color: "rgb(var(--foreground))" }}
            itemStyle={{ color: "rgb(var(--foreground))" }}
            formatter={(value, name) => [Number(value) || 0, String(name)]}
          />
          <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, color: "rgb(var(--foreground))" }} />
        </PieChart>
      </ResponsiveContainer>
    ),
  };
});

export const VentasPanel: React.FC<Props> = ({ ventas, loading }) => {
  const [drawer, setDrawer] = useState(false);

  const total = ventas?.total ?? 0;
  const data = (ventas?.by_modality ?? []).map((m) => ({
    name: modalityLabel(m.modality),
    value: m.count,
  }));

  const tableRows = (ventas?.by_modality ?? []).map((m) => ({
    Modalidad: modalityLabel(m.modality),
    Cantidad: m.count,
    "%": total > 0 ? `${Math.round((m.count / total) * 100)}%` : "0%",
  }));

  return (
    <div className="rounded-xl border border-border bg-card p-4 flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs text-muted-foreground">Distribución</p>
          <h3 className="text-base font-semibold text-foreground">Ventas por modalidad</h3>
        </div>
        <button type="button" onClick={() => setDrawer(true)} className="text-muted-foreground hover:text-foreground" title="Ver tabla" aria-label="Ver tabla">
          <Table2 className="h-4 w-4" />
        </button>
      </div>

      {loading && <p className="text-sm text-muted-foreground py-8 text-center">Cargando...</p>}

      {!loading && total === 0 && (
        <p className="text-sm text-muted-foreground py-8 text-center">Sin ventas en el período</p>
      )}

      {!loading && total > 0 && (
        <Suspense fallback={<p className="text-sm text-muted-foreground py-8 text-center">Cargando gráfico...</p>}>
          <VentasChart data={data} />
        </Suspense>
      )}

      <TableDrawer
        title="Ventas por modalidad"
        open={drawer}
        onClose={() => setDrawer(false)}
        columns={["Modalidad", "Cantidad", "%"]}
        rows={tableRows}
      />
    </div>
  );
};
