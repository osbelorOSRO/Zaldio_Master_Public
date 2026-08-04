import type { ThreadAssignmentSettings } from "@/modules/tenant/settings/types/settings";
import type { UpdateThreadAssignmentSettingsFn } from "../hooks/useThreadAssignmentSettings";
import { INPUT_CLS } from "./constants";

const TIMEZONE_OPTIONS = [
  "America/Santiago",
  "America/Bogota",
  "America/Lima",
  "America/Mexico_City",
  "America/Argentina/Buenos_Aires",
  "America/Montevideo",
  "America/La_Paz",
  "Europe/Madrid",
];

interface GeneralSettingsFieldsProps {
  settings: ThreadAssignmentSettings;
  onUpdate: UpdateThreadAssignmentSettingsFn;
}

export function GeneralSettingsFields({ settings, onUpdate }: GeneralSettingsFieldsProps) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <label className="space-y-2">
        <span className="text-sm font-medium">Modo</span>
        <select
          className={INPUT_CLS}
          value={settings.mode}
          onChange={(event) =>
            onUpdate("mode", event.target.value as ThreadAssignmentSettings["mode"])
          }
        >
          <option value="manual">Manual</option>
          <option value="claim">Claim</option>
          <option value="round_robin">Round robin</option>
        </select>
      </label>

      <label className="space-y-2">
        <span className="text-sm font-medium">Alcance</span>
        <select
          className={INPUT_CLS}
          value={settings.assignment_scope}
          onChange={(event) =>
            onUpdate(
              "assignment_scope",
              event.target.value as ThreadAssignmentSettings["assignment_scope"],
            )
          }
        >
          <option value="by_phone_access">Por número WhatsApp</option>
          <option value="all_agents">Todos los agentes</option>
        </select>
      </label>

      <label className="space-y-2">
        <span className="text-sm font-medium">Zona horaria</span>
        <input
          list="tenant-timezones"
          className={INPUT_CLS}
          value={settings.timezone}
          onChange={(event) => onUpdate("timezone", event.target.value)}
          placeholder="America/Santiago"
        />
        <datalist id="tenant-timezones">
          {TIMEZONE_OPTIONS.map((timezone) => (
            <option key={timezone} value={timezone}>
              {timezone}
            </option>
          ))}
        </datalist>
      </label>
    </div>
  );
}
