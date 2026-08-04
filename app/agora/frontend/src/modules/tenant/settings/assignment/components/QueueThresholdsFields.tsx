import type { ThreadAssignmentSettings } from "@/modules/tenant/settings/types/settings";
import type { UpdateThreadAssignmentSettingsFn } from "../hooks/useThreadAssignmentSettings";
import { INPUT_CLS } from "./constants";

interface QueueThresholdsFieldsProps {
  settings: ThreadAssignmentSettings;
  onUpdate: UpdateThreadAssignmentSettingsFn;
}

export function QueueThresholdsFields({ settings, onUpdate }: QueueThresholdsFieldsProps) {
  return (
    <>
      <label className="space-y-2">
        <span className="text-sm font-medium">Máximo de threads humanos abiertos por agente</span>
        <input
          type="number"
          min={1}
          max={500}
          className={INPUT_CLS}
          value={settings.max_open_threads_per_user ?? ""}
          onChange={(event) =>
            onUpdate(
              "max_open_threads_per_user",
              event.target.value ? Number(event.target.value) : null,
            )
          }
          placeholder="Sin límite"
        />
      </label>

      <div className="space-y-3 rounded-xl border border-border bg-background p-4">
        <div>
          <div className="text-sm font-medium">Umbrales de espera en cola humana</div>
          <div className="text-xs text-muted-foreground">
            Minutos hábiles (según horario operativo) antes de marcar un chat en alerta o crítico. El backend calcula los niveles.
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <label className="space-y-2">
            <span className="text-sm font-medium">Alerta (warning)</span>
            <input
              type="number"
              min={1}
              max={1440}
              className={INPUT_CLS}
              value={settings.queue_warning_minutes}
              onChange={(event) =>
                onUpdate("queue_warning_minutes", Number(event.target.value) || 1)
              }
            />
          </label>
          <label className="space-y-2">
            <span className="text-sm font-medium">Crítico</span>
            <input
              type="number"
              min={2}
              max={2880}
              className={INPUT_CLS}
              value={settings.queue_critical_minutes}
              onChange={(event) =>
                onUpdate("queue_critical_minutes", Number(event.target.value) || 2)
              }
            />
          </label>
        </div>
        {settings.queue_critical_minutes <= settings.queue_warning_minutes && (
          <div className="text-xs text-destructive">
            El umbral crítico debe ser mayor que el de alerta.
          </div>
        )}
      </div>
    </>
  );
}
