import { Plus, Save, Smartphone, Trash2 } from "lucide-react";
import { HelpIcon } from "./HelpIcon";
import { INPUT_CLS } from "./helpers";

export type PhoneDraft = { id: string; phone: string; label: string; sessionId: string };

export type TenantPhonesPanelProps = {
  drafts: PhoneDraft[];
  saving: boolean;
  onAdd: () => void;
  onUpdate: (index: number, patch: Partial<{ phone: string; label: string; sessionId: string }>) => void;
  onRemove: (index: number) => void;
  onSave: () => void;
};

export function TenantPhonesPanel({ drafts, saving, onAdd, onUpdate, onRemove, onSave }: TenantPhonesPanelProps) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Smartphone className="h-4 w-4 text-muted-foreground" />
          <h3 className="text-sm font-semibold">Teléfonos</h3>
          <HelpIcon label="Teléfonos asociados al tenant y a sus sesiones WA." />
        </div>
        <button
          type="button"
          onClick={onAdd}
          className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm hover:bg-input"
        >
          <Plus className="h-4 w-4" />
          Agregar
        </button>
      </div>

      <div className="mt-4 space-y-3">
        {drafts.length === 0 ? (
          <div className="rounded-lg border border-border bg-muted px-3 py-3 text-sm text-muted-foreground">
            No hay teléfonos registrados.
          </div>
        ) : (
          drafts.map((item, index) => (
            <div key={item.id} className="grid gap-2 md:grid-cols-[1fr_1fr_1fr_auto]">
              <input
                className={INPUT_CLS}
                placeholder="56911111111"
                aria-label="Teléfono"
                value={item.phone}
                onChange={(e) => onUpdate(index, { phone: e.target.value })}
              />
              <input
                className={INPUT_CLS}
                placeholder="Etiqueta"
                aria-label="Etiqueta del teléfono"
                value={item.label}
                onChange={(e) => onUpdate(index, { label: e.target.value })}
              />
              <input
                className={INPUT_CLS}
                placeholder="sessionId"
                aria-label="Session ID del teléfono"
                value={item.sessionId}
                onChange={(e) => onUpdate(index, { sessionId: e.target.value })}
              />
              <button aria-label="Eliminar número de teléfono"
                type="button"
                onClick={() => onRemove(index)}
                className="inline-flex items-center justify-center rounded-lg border border-destructive/30 px-3 py-2 text-destructive hover:bg-destructive/10"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))
        )}
      </div>

      <div className="mt-4 flex justify-end">
        <button
          type="button"
          onClick={onSave}
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-lg border border-border px-4 py-2 text-sm hover:bg-input disabled:opacity-50"
        >
          <Save className="h-4 w-4" />
          {saving ? "Guardando..." : "Guardar teléfonos"}
        </button>
      </div>
    </div>
  );
}
