import React, { Suspense, useState } from "react";
import { Table2 } from "lucide-react";
import { TableDrawer } from "./TableDrawer";
import type { FunnelResult } from "@/services/estadisticas.service";

const STAGES = [
  { key: "total_threads",  label: "Leads",          fill: "#F97316" },
  { key: "responded",      label: "Respondieron",   fill: "#FB923C" },
  { key: "reached_human",  label: "Llegaron a humano", fill: "#FDBA74" },
  { key: "won",            label: "Ganados",        fill: "#FED7AA" },
];

interface Props { funnel: FunnelResult | null; loading: boolean }

type FunnelChartPoint = { name: string; value: number; fill: string };

const ConversionFunnelChart = React.lazy(async () => {
  const { FunnelChart, Funnel, Tooltip, LabelList, ResponsiveContainer } = await import("recharts");

  return {
    default: ({
      chartData,
      selected,
      onSelectedChange,
    }: {
      chartData: FunnelChartPoint[];
      selected: string | null;
      onSelectedChange: (value: string | null) => void;
    }) => (
      <ResponsiveContainer width="100%" height={260}>
        <FunnelChart>
          <Tooltip
            contentStyle={{ background: "rgb(var(--card))", border: "1px solid rgb(var(--border))", borderRadius: 8 }}
            labelStyle={{ color: "rgb(var(--foreground))" }}
            itemStyle={{ color: "rgb(var(--foreground))" }}
            formatter={(value, name) => [(Number(value) || 0).toLocaleString(), String(name)]}
          />
          <Funnel
            dataKey="value"
            data={chartData}
            isAnimationActive
            onClick={(d: unknown) => {
              const name = (d as { name?: string }).name;
              if (name) onSelectedChange(name === selected ? null : name);
            }}
          >
            <LabelList
              dataKey="name"
              position="right"
              className="text-xs fill-foreground"
              style={{ fontSize: 12 }}
            />
            <LabelList
              dataKey="value"
              position="center"
              className="text-xs font-bold fill-white"
              style={{ fontSize: 12 }}
            />
          </Funnel>
        </FunnelChart>
      </ResponsiveContainer>
    ),
  };
});

export const FunnelPanel: React.FC<Props> = ({ funnel, loading }) => {
  const [drawer, setDrawer] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);

  const chartData = STAGES.map((s) => ({
    name: s.label,
    value: funnel ? (funnel as unknown as Record<string, number>)[s.key] : 0,
    fill: s.fill,
  }));

  const tableRows = STAGES.map((s) => ({
    Etapa: s.label,
    Cantidad: funnel ? (funnel as unknown as Record<string, number>)[s.key] : 0,
    "%": funnel ? `${(funnel as unknown as Record<string, number>)[s.key.replace("total_threads", "total_threads").replace("responded", "responded_pct").replace("reached_human", "reached_human_pct").replace("won", "won_pct")] ?? 100}%` : "—",
    "Simplifica ok %": s.key === "responded" ? `${funnel?.simplifica_ok_pct ?? 0}%` : "—",
    "Precheck ok %": s.key === "responded" ? `${funnel?.precheck_ok_pct ?? 0}%` : "—",
  }));

  const selectedStage = selected
    ? STAGES.find((s) => s.label === selected)
    : null;

  return (
    <div className="rounded-xl border border-border bg-card p-4 flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs text-muted-foreground">Embudo de conversión</p>
          <h3 className="text-base font-semibold text-foreground">Funnel</h3>
        </div>
        <button type="button" onClick={() => setDrawer(true)} className="text-muted-foreground hover:text-foreground" title="Ver tabla" aria-label="Ver tabla">
          <Table2 className="h-4 w-4" />
        </button>
      </div>

      {loading && <p className="text-sm text-muted-foreground py-8 text-center">Cargando...</p>}

      {!loading && (
        <Suspense fallback={<p className="text-sm text-muted-foreground py-8 text-center">Cargando gráfico...</p>}>
          <ConversionFunnelChart chartData={chartData} selected={selected} onSelectedChange={setSelected} />
        </Suspense>
      )}

      {/* Panel de etapa seleccionada */}
      {selectedStage && funnel && (
        <div className="rounded-lg border border-border bg-input p-3">
          <p className="text-xs font-medium text-foreground mb-2">{selectedStage.label}</p>
          <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
            {selectedStage.key === "responded" && (
              <>
                <span>Simplifica respondió: <strong className="text-foreground">{funnel.simplifica_ok_pct}%</strong></span>
                <span>Precheck disponible: <strong className="text-foreground">{funnel.precheck_ok_pct}%</strong></span>
              </>
            )}
            {selectedStage.key === "reached_human" && funnel.avg_queue_wait_ms !== null && (
              <span>Tiempo prom. en cola: <strong className="text-foreground">
                {Math.round(funnel.avg_queue_wait_ms / 60000)}m {Math.round((funnel.avg_queue_wait_ms % 60000) / 1000)}s
              </strong></span>
            )}
            {selectedStage.key === "won" && (
              <span className="text-muted-foreground text-xs italic">
                Ventas vinculadas al thread. Los registros históricos sin session_id no aparecen aquí.
              </span>
            )}
            {(selectedStage.key === "total_threads") && (
              <span>Total en período: <strong className="text-foreground">{funnel.total_threads.toLocaleString()}</strong></span>
            )}
          </div>
        </div>
      )}

      <TableDrawer
        title="Funnel de conversión"
        open={drawer}
        onClose={() => setDrawer(false)}
        columns={["Etapa", "Cantidad", "%", "Simplifica ok %", "Precheck ok %"]}
        rows={tableRows}
      />
    </div>
  );
};
