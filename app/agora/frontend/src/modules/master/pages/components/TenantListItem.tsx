import { Archive, PauseCircle, PlayCircle } from "lucide-react";
import type { MasterTenant } from "../../services/masterTenants.service";
import { CopyFieldRow } from "./CopyFieldRow";
import { formatDate, statusStyles } from "./helpers";

export type TenantListItemProps = {
  item: MasterTenant;
  selected: boolean;
  copiedKey: string | null;
  onCopy: (key: string, value?: string | null) => void;
  onSelect: (tenantId: string) => void;
  onSuspend: (tenantId: string) => void;
  onReactivate: (tenantId: string) => void;
  onArchive: (tenantId: string) => void;
};

export function TenantListItem({
  item,
  selected,
  copiedKey,
  onCopy,
  onSelect,
  onSuspend,
  onReactivate,
  onArchive,
}: TenantListItemProps) {
  return (
    <article
      className={`rounded-xl border p-4 transition ${selected ? "border-primary bg-card" : "border-border bg-muted"}`}
    >
      <div className="flex flex-col gap-3 xl:flex-row xl:items-start xl:justify-between">
        <button
          type="button"
          onClick={() => onSelect(item.id)}
          className="space-y-2 text-left"
        >
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-lg font-semibold">{item.name}</h3>
            <span className={`rounded-full border px-2 py-0.5 text-xs font-medium ${statusStyles[item.status]}`}>
              {item.status}
            </span>
            <span className="rounded-full border border-border px-2 py-0.5 text-xs text-muted-foreground">
              {item.dbMode}
            </span>
          </div>
          <div className="space-y-2 text-sm text-muted-foreground">
            <CopyFieldRow
              label="Tenant ID"
              value={item.id}
              copyKey={`tenant-id-${item.id}`}
              copyLabel="Copiar Tenant ID"
              copiedKey={copiedKey}
              onCopy={onCopy}
              help="Clave interna del tenant. Sirve para identificarlo en BD, sesión y rutas técnicas."
            />
            <CopyFieldRow
              label="Subdominio"
              value={item.subdomain}
              copyKey={`tenant-subdomain-${item.id}`}
              copyLabel="Copiar subdominio"
              copiedKey={copiedKey}
              onCopy={onCopy}
              help="Slug público del tenant. No crea la BD ni cambia el backend por sí solo."
            />
          </div>
          <dl className="grid gap-1 text-sm text-muted-foreground">
            <div>BD: {item.operationalDbName || "—"} @ {item.operationalDbHost || "—"}</div>
            <div>Actualizado: {formatDate(item.updatedAt)}</div>
          </dl>
        </button>

        <div className="flex flex-wrap gap-2">
          {item.status !== "suspended" ? (
            <button
              type="button"
              onClick={() => onSuspend(item.id)}
              className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm text-foreground hover:bg-input"
            >
              <PauseCircle className="h-4 w-4" />
              Suspender
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onReactivate(item.id)}
              className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm text-foreground hover:bg-input"
            >
              <PlayCircle className="h-4 w-4" />
              Reactivar
            </button>
          )}
          {item.status !== "archived" ? (
            <button
              type="button"
              onClick={() => onArchive(item.id)}
              className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm text-foreground hover:bg-input"
            >
              <Archive className="h-4 w-4" />
              Archivar
            </button>
          ) : null}
        </div>
      </div>
    </article>
  );
}
