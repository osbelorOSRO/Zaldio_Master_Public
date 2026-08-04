import { Plus, Trash2 } from "lucide-react";
import type { ThreadAssignmentScheduleEntry } from "@/modules/tenant/settings/types/settings";
import { INPUT_CLS } from "./constants";

const WEEKDAYS: Array<{ value: ThreadAssignmentScheduleEntry["weekday"]; label: string }> = [
  { value: 1, label: "Lunes" },
  { value: 2, label: "Martes" },
  { value: 3, label: "Miércoles" },
  { value: 4, label: "Jueves" },
  { value: 5, label: "Viernes" },
  { value: 6, label: "Sábado" },
  { value: 0, label: "Domingo" },
];

interface HumanScheduleEditorProps {
  schedule: ThreadAssignmentScheduleEntry[];
  onAddEntry: (weekday: ThreadAssignmentScheduleEntry["weekday"]) => void;
  onUpdateEntry: (index: number, patch: Partial<ThreadAssignmentScheduleEntry>) => void;
  onRemoveEntry: (index: number) => void;
}

export function HumanScheduleEditor({
  schedule,
  onAddEntry,
  onUpdateEntry,
  onRemoveEntry,
}: HumanScheduleEditorProps) {
  return (
    <div className="space-y-3 rounded-xl border border-border bg-background p-4">
      <div className="flex items-center justify-between">
        <div>
          <div className="text-sm font-medium">Horario operativo humano</div>
          <div className="text-xs text-muted-foreground">
            Si no cargas ventanas, no se aplica restricción horaria.
          </div>
        </div>
      </div>

      <div className="space-y-4">
        {WEEKDAYS.map((day) => {
          const rows = schedule.reduce<
            Array<{ entry: ThreadAssignmentScheduleEntry; index: number }>
          >((acc, entry, index) => {
            if (entry.weekday === day.value) acc.push({ entry, index });
            return acc;
          }, []);

          return (
            <div key={day.value} className="space-y-2 rounded-lg border border-border p-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">{day.label}</span>
                <button
                  type="button"
                  onClick={() => onAddEntry(day.value)}
                  className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs font-medium text-foreground hover:bg-input"
                >
                  <Plus size={14} />
                  Agregar tramo
                </button>
              </div>

              {rows.length === 0 ? (
                <p className="text-xs text-muted-foreground">Cerrado</p>
              ) : (
                <div className="space-y-2">
                  {rows.map(({ entry, index }) => (
                    <div key={`${day.value}-${index}`} className="grid gap-2 md:grid-cols-[1fr_1fr_auto]">
                      <input
                        type="time"
                        aria-label="Hora de inicio"
                        className={INPUT_CLS}
                        value={entry.start_time}
                        onChange={(event) =>
                          onUpdateEntry(index, { start_time: event.target.value })
                        }
                      />
                      <input
                        type="time"
                        aria-label="Hora de fin"
                        className={INPUT_CLS}
                        value={entry.end_time}
                        onChange={(event) =>
                          onUpdateEntry(index, { end_time: event.target.value })
                        }
                      />
                      <button aria-label="Eliminar horario"
                        type="button"
                        onClick={() => onRemoveEntry(index)}
                        className="inline-flex items-center justify-center rounded-md border border-border px-3 py-2 text-foreground hover:bg-input"
                        title="Eliminar tramo"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
