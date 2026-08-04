import { Plus, Power } from "lucide-react";
import { HelpIcon } from "./HelpIcon";
import { INPUT_CLS } from "./helpers";

export type SessionFormState = {
  sessionId: string;
  authFolder: string;
  label: string;
  start: boolean;
};

export type TenantSessionCreateFormProps = {
  form: SessionFormState;
  creating: boolean;
  onChange: (patch: Partial<SessionFormState>) => void;
  onSubmit: (event: React.FormEvent) => void;
};

export function TenantSessionCreateForm({ form, creating, onChange, onSubmit }: TenantSessionCreateFormProps) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="flex items-center gap-2">
        <Power className="h-4 w-4 text-muted-foreground" />
        <h3 className="text-sm font-semibold">Crear sesión WA</h3>
        <HelpIcon label="Crea una sesión Baileys asociada al tenant seleccionado." />
      </div>
      <form onSubmit={onSubmit} className="mt-4 grid gap-3 md:grid-cols-2">
        <input
          className={INPUT_CLS}
          placeholder="sessionId"
          aria-label="Session ID"
          value={form.sessionId}
          onChange={(e) => onChange({ sessionId: e.target.value })}
          required
        />
        <input
          className={INPUT_CLS}
          placeholder="authFolder (opcional)"
          aria-label="Carpeta de autenticación (opcional)"
          value={form.authFolder}
          onChange={(e) => onChange({ authFolder: e.target.value })}
        />
        <input
          className={INPUT_CLS}
          placeholder="label (opcional)"
          aria-label="Etiqueta (opcional)"
          value={form.label}
          onChange={(e) => onChange({ label: e.target.value })}
        />
        <label className="md:col-span-2 flex items-center gap-2 text-sm text-muted-foreground">
          <input
            type="checkbox"
            checked={form.start}
            onChange={(e) => onChange({ start: e.target.checked })}
          />
          iniciar inmediatamente
        </label>
        <div className="md:col-span-2 flex justify-end">
          <button
            type="submit"
            disabled={creating}
            className="inline-flex items-center gap-2 rounded-lg border border-border px-4 py-2 text-sm hover:bg-input disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            {creating ? "Creando..." : "Crear sesión"}
          </button>
        </div>
      </form>
    </div>
  );
}
