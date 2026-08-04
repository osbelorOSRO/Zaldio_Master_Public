import type { MasterTenant } from "../../services/masterTenants.service";
import { TenantListItem } from "./TenantListItem";

export type TenantsListProps = {
  items: MasterTenant[];
  loading: boolean;
  selectedTenantId: string | null;
  copiedKey: string | null;
  onCopy: (key: string, value?: string | null) => void;
  onSelect: (tenantId: string) => void;
  onSuspend: (tenantId: string) => void;
  onReactivate: (tenantId: string) => void;
  onArchive: (tenantId: string) => void;
};

export function TenantsList({
  items,
  loading,
  selectedTenantId,
  copiedKey,
  onCopy,
  onSelect,
  onSuspend,
  onReactivate,
  onArchive,
}: TenantsListProps) {
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-base font-bold">Tenants registrados</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Selecciona un tenant para administrar su estado, teléfonos y sesiones.
        </p>
      </div>

      <div className="space-y-3">
        {loading ? (
          <div className="rounded-xl border border-border bg-muted px-4 py-6 text-sm text-muted-foreground">
            Cargando tenants...
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-xl border border-border bg-muted px-4 py-6 text-sm text-muted-foreground">
            No hay tenants registrados todavía.
          </div>
        ) : (
          items.map((item) => (
            <TenantListItem
              key={item.id}
              item={item}
              selected={item.id === selectedTenantId}
              copiedKey={copiedKey}
              onCopy={onCopy}
              onSelect={onSelect}
              onSuspend={onSuspend}
              onReactivate={onReactivate}
              onArchive={onArchive}
            />
          ))
        )}
      </div>
    </div>
  );
}
