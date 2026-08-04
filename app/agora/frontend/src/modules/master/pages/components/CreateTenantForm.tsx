import { Building2 } from "lucide-react";
import type { CreateMasterTenantInput } from "../../services/masterTenants.service";
import { INPUT_CLS } from "./helpers";

export type CreateTenantFormProps = {
  form: CreateMasterTenantInput;
  submitting: boolean;
  onChange: (field: keyof CreateMasterTenantInput, value: string) => void;
  onSubmit: (event: React.FormEvent) => void;
};

export function CreateTenantForm({ form, submitting, onChange, onSubmit }: CreateTenantFormProps) {
  return (
    <form onSubmit={onSubmit} className="space-y-4 rounded-xl border border-border bg-muted p-5">
      <div>
        <h2 className="text-base font-bold">Crear tenant</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          `internal` registra tenant operativo local; `external` registra tenant con BD externa.
        </p>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <label className="space-y-1">
          <span className="text-xs text-muted-foreground">Tenant ID</span>
          <input className={INPUT_CLS} value={form.id} onChange={(e) => onChange("id", e.target.value)} required />
        </label>
        <label className="space-y-1">
          <span className="text-xs text-muted-foreground">Nombre</span>
          <input className={INPUT_CLS} value={form.name} onChange={(e) => onChange("name", e.target.value)} required />
        </label>
        <label className="space-y-1">
          <span className="text-xs text-muted-foreground">Subdominio</span>
          <input className={INPUT_CLS} value={form.subdomain} onChange={(e) => onChange("subdomain", e.target.value)} required />
        </label>
        <label className="space-y-1">
          <span className="text-xs text-muted-foreground">Modo BD</span>
          <select className={INPUT_CLS} value={form.dbMode} onChange={(e) => onChange("dbMode", e.target.value)}>
            <option value="internal">internal</option>
            <option value="external">external</option>
          </select>
        </label>
        <label className="space-y-1">
          <span className="text-xs text-muted-foreground">BD operativa</span>
          <input className={INPUT_CLS} value={form.operationalDbName || ""} onChange={(e) => onChange("operationalDbName", e.target.value)} />
        </label>
        <label className="space-y-1">
          <span className="text-xs text-muted-foreground">Host BD</span>
          <input className={INPUT_CLS} value={form.operationalDbHost || ""} onChange={(e) => onChange("operationalDbHost", e.target.value)} />
        </label>
        <label className="space-y-1 md:col-span-2">
          <span className="text-xs text-muted-foreground">Frontend URL</span>
          <input className={INPUT_CLS} value={form.frontendPublicUrl || ""} onChange={(e) => onChange("frontendPublicUrl", e.target.value)} />
        </label>
        <label className="space-y-1">
          <span className="text-xs text-muted-foreground">WebSocket URL</span>
          <input className={INPUT_CLS} value={form.websocketPublicUrl || ""} onChange={(e) => onChange("websocketPublicUrl", e.target.value)} />
        </label>
        <label className="space-y-1">
          <span className="text-xs text-muted-foreground">WA URL</span>
          <input className={INPUT_CLS} value={form.waPublicUrl || ""} onChange={(e) => onChange("waPublicUrl", e.target.value)} />
        </label>
        <label className="space-y-1 md:col-span-2">
          <span className="text-xs text-muted-foreground">Notas</span>
          <textarea className={INPUT_CLS} value={form.notes || ""} onChange={(e) => onChange("notes", e.target.value)} rows={3} />
        </label>
      </div>

      <button
        type="submit"
        disabled={submitting}
        className="inline-flex items-center gap-2 rounded-lg border border-border px-4 py-2 text-sm font-medium hover:bg-input disabled:opacity-50"
      >
        <Building2 className="h-4 w-4" />
        {submitting ? "Creando..." : "Crear tenant"}
      </button>
    </form>
  );
}
