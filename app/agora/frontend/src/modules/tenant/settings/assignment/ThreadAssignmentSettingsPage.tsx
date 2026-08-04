import { AssignmentToggles } from "./components/AssignmentToggles";
import { BehaviorInfoPanel } from "./components/BehaviorInfoPanel";
import { GeneralSettingsFields } from "./components/GeneralSettingsFields";
import { HumanScheduleEditor } from "./components/HumanScheduleEditor";
import { QueueThresholdsFields } from "./components/QueueThresholdsFields";
import { SaveBar } from "@/components/SaveBar";
import { useThreadAssignmentSettings } from "./hooks/useThreadAssignmentSettings";

export default function ThreadAssignmentSettingsPage() {
  const {
    settings,
    loading,
    saving,
    error,
    update,
    save,
    addScheduleEntry,
    updateScheduleEntry,
    removeScheduleEntry,
  } = useThreadAssignmentSettings();

  return (
    <section className="space-y-6 text-foreground">
      <div>
        <h1 className="text-3xl font-bold">Asignación humana</h1>
        <p className="mt-2 max-w-3xl text-sm text-muted-foreground">
          Define cómo este tenant reparte los threads que entran a modo HUMAN.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-4 rounded-2xl border border-border bg-muted p-6">
          {loading ? (
            <p className="text-sm text-muted-foreground">Cargando configuración...</p>
          ) : (
            <>
              <GeneralSettingsFields settings={settings} onUpdate={update} />
              <AssignmentToggles settings={settings} onUpdate={update} />
              <QueueThresholdsFields settings={settings} onUpdate={update} />
              <HumanScheduleEditor
                schedule={settings.schedule}
                onAddEntry={addScheduleEntry}
                onUpdateEntry={updateScheduleEntry}
                onRemoveEntry={removeScheduleEntry}
              />
              <SaveBar
                error={error}
                saving={saving}
                disabled={
                  saving ||
                  loading ||
                  settings.queue_critical_minutes <= settings.queue_warning_minutes
                }
                onSave={() => void save()}
                label="Guardar política"
              />
            </>
          )}
        </div>

        <BehaviorInfoPanel />
      </div>
    </section>
  );
}
