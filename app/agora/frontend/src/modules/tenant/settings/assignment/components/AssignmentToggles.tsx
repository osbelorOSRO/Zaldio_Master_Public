import type { ThreadAssignmentSettings } from "@/modules/tenant/settings/types/settings";
import type { UpdateThreadAssignmentSettingsFn } from "../hooks/useThreadAssignmentSettings";

interface AssignmentTogglesProps {
  settings: ThreadAssignmentSettings;
  onUpdate: UpdateThreadAssignmentSettingsFn;
}

export function AssignmentToggles({ settings, onUpdate }: AssignmentTogglesProps) {
  return (
    <>
      {/* eslint-disable-next-line jsx-a11y/label-has-associated-control -- toggle accesible: checkbox asociado + texto visible anidado */}
      <label className="flex items-center justify-between rounded-xl border border-border bg-background px-4 py-3 text-sm" htmlFor="assign-reassignment">
        <div>
          <div className="font-medium">Permitir reasignación manual</div>
          <div className="text-muted-foreground">
            Habilita liberar o mover threads ya tomados.
          </div>
        </div>
        <input
          type="checkbox"
          checked={settings.allow_reassignment}
          onChange={(event) => onUpdate("allow_reassignment", event.target.checked)}
          className="h-4 w-4 accent-primary"
        />
      </label>

      {/* eslint-disable-next-line jsx-a11y/label-has-associated-control -- toggle accesible: checkbox asociado + texto visible anidado */}
      <label className="flex items-center justify-between rounded-xl border border-border bg-background px-4 py-3 text-sm" htmlFor="assign-auto-human">
        <div>
          <div className="font-medium">Autoasignar al entrar a HUMAN</div>
          <div className="text-muted-foreground">
            Solo aplica cuando el modo es round robin.
          </div>
        </div>
        <input
          type="checkbox"
          checked={settings.auto_assign_on_human}
          onChange={(event) => onUpdate("auto_assign_on_human", event.target.checked)}
          disabled={settings.mode !== "round_robin"}
          className="h-4 w-4 accent-primary disabled:opacity-40"
        />
      </label>

      {/* eslint-disable-next-line jsx-a11y/label-has-associated-control -- toggle accesible: checkbox asociado + texto visible anidado */}
      <label className="flex items-center justify-between rounded-xl border border-border bg-background px-4 py-3 text-sm" htmlFor="assign-sticky">
        <div>
          <div className="font-medium">Sticky assignment</div>
          <div className="text-muted-foreground">
            Si el último agente sigue elegible, devolverle el thread antes del round robin.
          </div>
        </div>
        <input
          type="checkbox"
          checked={settings.sticky_assignment}
          onChange={(event) => onUpdate("sticky_assignment", event.target.checked)}
          className="h-4 w-4 accent-primary"
        />
      </label>
    </>
  );
}
