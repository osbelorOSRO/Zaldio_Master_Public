import { useState, useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bot } from "lucide-react";
import {
  getAllIntegrationConfigs,
  type IntegrationConfig,
  type IntegrationType,
} from "@/services/integrationConfig.service";
import { ChannelPanel } from "./components/ChannelPanel";
import { CHANNELS } from "./botShared";
import { LoadingState } from "@/components/LoadingState";

const integrationConfigsKey = ["integrations", "configs"] as const;

export default function BotConfigPage() {
  const qc = useQueryClient();
  const [activeTab, setActiveTab] = useState<IntegrationType>("WHATSAPP");

  const { data: configs, isLoading: loading, isError } = useQuery({
    queryKey: integrationConfigsKey,
    queryFn: async () => {
      const list = await getAllIntegrationConfigs();
      return Object.fromEntries(list.map((c) => [c.integration_type, c])) as Record<
        IntegrationType,
        IntegrationConfig
      >;
    },
  });

  const handleUpdate = useCallback((updated: IntegrationConfig) => {
    qc.setQueryData(integrationConfigsKey, (prev: Record<IntegrationType, IntegrationConfig> | undefined) =>
      prev ? { ...prev, [updated.integration_type]: updated } : prev,
    );
  }, [qc]);

  if (loading) return <LoadingState className="p-8 text-sm text-muted-foreground" />;
  if (isError) return <div className="p-8 text-destructive text-sm">No se pudo cargar la configuración</div>;
  if (!configs) return null;

  const activeConfig = configs[activeTab];

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-foreground flex items-center gap-3">
          <Bot size={28} className="text-primary" />
          Configuración de Bot
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Saludo de bienvenida y automatización de conversación por canal de integración.
        </p>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 border-b border-border">
        {CHANNELS.map(({ type, label }) => (
          <button
            type="button"
            key={type}
            onClick={() => setActiveTab(type)}
            className={`inline-flex items-center gap-2 px-4 py-3 text-xs font-bold uppercase tracking-[0.18em] transition-all border-b-2 -mb-px ${
              activeTab === type
                ? "border-primary text-primary"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Descripción del canal */}
      <p className="text-xs text-muted-foreground -mt-2">
        {CHANNELS.find((c) => c.type === activeTab)?.description}
      </p>

      {/* Panel del canal activo */}
      <div className="pt-2">
        <ChannelPanel config={activeConfig} onUpdate={handleUpdate} />
      </div>
    </section>
  );
}
