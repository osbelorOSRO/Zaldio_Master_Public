import React from "react";
import { useDashboard } from "./hooks/useDashboard";
import { DashFiltersBar } from "./components/DashFiltersBar";
import { KpiCards } from "./components/KpiCards";
import { FunnelPanel } from "./components/FunnelPanel";
import { SemanalPanel } from "./components/SemanalPanel";
import { VentasPanel } from "./components/VentasPanel";
import { VentasKpisPanel } from "./components/VentasKpisPanel";
import { PyramidPanel } from "./components/PyramidPanel";
import { CanalPanel } from "./components/CanalPanel";
import { AnunciosPanel } from "./components/AnunciosPanel";
import { AgentesPanel } from "./components/AgentesPanel";

export const DashboardPage: React.FC = () => {
  const { draft, setDraft, apply, data } = useDashboard();
  const { funnel, leads, ventas, semanal, disponibilidad, canales, anuncios, agentes, loading } = data;

  return (
    <div className="flex flex-col gap-6 p-6">
      <div>
        <h1 className="text-xl font-semibold text-foreground">Dashboard operativo</h1>
        <p className="text-sm text-muted-foreground">Vista consolidada del período seleccionado</p>
      </div>

      {/* Filtros globales */}
      <DashFiltersBar
        draft={draft}
        canales={canales}
        onChange={setDraft}
        onApply={apply}
        loading={loading}
      />

      {/* Fila 1: 6 KPIs (4 de funnel + Simplifica + Precheck) */}
      <KpiCards funnel={funnel} disponibilidad={disponibilidad} loading={loading} />

      {/* Fila 2: Funnel | Semanal | Canal */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <FunnelPanel funnel={funnel} loading={loading} />
        <SemanalPanel semanal={semanal} loading={loading} />
        <CanalPanel leads={leads} loading={loading} />
      </div>

      {/* Fila 3: Dona ventas | KPIs ventas apilados | Pirámide etaria */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <VentasPanel ventas={ventas} loading={loading} />
        <VentasKpisPanel ventas={ventas} loading={loading} />
        <PyramidPanel pyramid={leads?.pyramid ?? []} loading={loading} />
      </div>

      {/* Fila 4: Anuncios → conversaciones | Trazabilidad por agente */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <AnunciosPanel anuncios={anuncios} loading={loading} />
        <AgentesPanel agentes={agentes} loading={loading} />
      </div>
    </div>
  );
};
