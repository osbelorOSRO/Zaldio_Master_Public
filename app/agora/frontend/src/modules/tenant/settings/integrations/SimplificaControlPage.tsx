import { useQuery } from "@tanstack/react-query";
import { Cpu, Package, Activity } from "lucide-react";
import { getSimplificaControlData, type SimplificaControlData } from "@/modules/tenant/settings/integrations/simplificaControl.service";
import { LoadingState } from "@/components/LoadingState";

const simplificaControlKey = ["simplifica", "control"] as const;

function ArtifactCard({ label, version, count }: { label: string; version: number; count: number }) {
  return (
    <div className="flex items-center justify-between py-2 px-3 bg-muted/40 rounded">
      <span className="text-xs font-medium text-foreground">{label}</span>
      <div className="flex items-center gap-3">
        <span className="text-xs text-muted-foreground">{count} artefactos</span>
        <span className="text-xs font-mono bg-primary/10 text-primary px-2 py-0.5 rounded">v{version}</span>
      </div>
    </div>
  );
}

export default function SimplificaControlPage() {
  const { data, isLoading, isError } = useQuery({
    queryKey: simplificaControlKey,
    queryFn: getSimplificaControlData,
    refetchInterval: 30_000,
  });

  if (isLoading) return <LoadingState className="p-8 text-sm text-muted-foreground" />;
  if (isError) return <div className="p-8 text-destructive text-sm">No se pudo cargar el estado de SIMPLIFICA</div>;

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-foreground flex items-center gap-3">
          <Cpu size={28} className="text-primary" />
          Control SIMPLIFICA
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Estado del motor de ventas automáticas, versiones de artefactos y canales activos.
        </p>
      </div>

      {data ? <Dashboard data={data} /> : null}
    </section>
  );
}

function Dashboard({ data }: { data: SimplificaControlData }) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* Artefactos */}
      <div className="border border-border rounded-lg p-4">
        <h2 className="text-sm font-semibold text-foreground flex items-center gap-2 mb-3">
          <Package size={16} className="text-muted-foreground" />
          Versiones publicadas
        </h2>
        <div className="space-y-2">
          <ArtifactCard label="Catálogo de textos" version={data.artifacts.textCatalogVersion} count={data.artifacts.textCount} />
          <ArtifactCard label="Flujos (flows)" version={data.artifacts.flowVersion} count={data.artifacts.flowCount} />
          <ArtifactCard label="Prompts" version={data.artifacts.promptVersion} count={data.artifacts.promptCount} />
        </div>
      </div>

      {/* Canales */}
      <div className="border border-border rounded-lg p-4">
        <h2 className="text-sm font-semibold text-foreground flex items-center gap-2 mb-3">
          <Activity size={16} className="text-muted-foreground" />
          Canales
        </h2>
        <div className="space-y-2">
          {data.channels.map((ch) => (
            <div key={ch.channel} className="flex items-center justify-between py-2 px-3 bg-muted/40 rounded">
              <span className="text-xs font-medium text-foreground">{ch.channel}</span>
              <div className="flex items-center gap-3">
                {ch.activeThreads > 0 && (
                  <span className="text-xs text-muted-foreground">{ch.activeThreads} activos</span>
                )}
                <span className={`text-xs px-2 py-0.5 rounded font-mono ${
                  ch.simplifica_enabled ? "bg-success/10 text-success" : "bg-muted text-muted-foreground"
                }`}>
                  {ch.simplifica_enabled ? "SIMPLIFICA ON" : "SIMPLIFICA OFF"}
                </span>
                {ch.enabled_tramites?.length ? (
                  <span className="text-[10px] text-muted-foreground">
                    {ch.enabled_tramites.map(t => t.replace(/_/g, " ")).join(", ")}
                  </span>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
