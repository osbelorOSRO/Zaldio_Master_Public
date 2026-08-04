import { useCallback } from "react";
import { MessageSquare, Cpu } from "lucide-react";
import { updateIntegrationConfig, type IntegrationConfig } from "@/services/integrationConfig.service";
import { Section } from "./Section";
import { Toggle } from "./Toggle";
import { WelcomeTextField } from "./WelcomeTextField";

export function ChannelPanel({
  config,
  onUpdate,
}: {
  config: IntegrationConfig;
  onUpdate: (updated: IntegrationConfig) => void;
}) {
  const patch = useCallback(
    async (payload: Parameters<typeof updateIntegrationConfig>[1]) => {
      const updated = await updateIntegrationConfig(config.integration_type, payload);
      onUpdate(updated);
    },
    [config.integration_type, onUpdate],
  );

  return (
    <div className="space-y-8">
      {/* Saludo */}
      <Section title="Saludo de bienvenida" icon={MessageSquare}>
        <div className="py-3 border-b border-border">
          <span className="block text-[10px] font-medium uppercase tracking-[0.18em] text-muted-foreground mb-2">
            Saludo activo
          </span>
          <div className="flex items-center gap-3">
            <Toggle
              enabled={config.welcome_enabled}
              onToggle={() => patch({ welcome_enabled: !config.welcome_enabled })}
              label="Saludo activo"
            />
            <span className="text-xs text-muted-foreground">
              {config.welcome_enabled ? "Se envía al primer mensaje del actor" : "Desactivado"}
            </span>
          </div>
        </div>
        {config.welcome_enabled && (
          <WelcomeTextField
            value={config.welcome_text}
            onSave={(val) => patch({ welcome_text: val })}
          />
        )}
      </Section>

      {/* SIMPLIFICA — ventas automatizadas */}
      <Section title="SIMPLIFICA (ventas automatizadas)" icon={Cpu}>
        <p className="text-xs text-muted-foreground mb-3">
          Sistema de ventas automáticas multitrámite. Cuando está activo, los mensajes en hilos
          con <code className="text-[11px] bg-input px-1 rounded">attention_mode = SIMPLIFICA</code> se
          procesan con el motor conversacional interno.
        </p>
        <div className="py-3 border-b border-border">
          <span className="block text-[10px] font-medium uppercase tracking-[0.18em] text-muted-foreground mb-2">
            Ventas automáticas
          </span>
          <div className="flex items-center gap-3">
            <Toggle
              enabled={config.simplifica_enabled}
              onToggle={() => patch({ simplifica_enabled: !config.simplifica_enabled })}
              label="SIMPLIFICA activo"
            />
            <span className="text-xs text-muted-foreground">
              {config.simplifica_enabled
                ? "SIMPLIFICA procesa los mensajes entrantes"
                : "SIMPLIFICA desactivado para este canal"}
            </span>
          </div>
        </div>
      </Section>
    </div>
  );
}
