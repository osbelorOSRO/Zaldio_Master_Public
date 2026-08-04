import { Activity } from "lucide-react";
import type { MasterTenantStatus } from "../../services/masterTenants.service";
import { HelpIcon } from "./HelpIcon";
import { healthBadgeClass, healthStyles } from "./helpers";

export type TenantStatusCardProps = {
  status: MasterTenantStatus;
  runtimeIsConfigured: boolean;
};

export function TenantStatusCard({ status, runtimeIsConfigured }: TenantStatusCardProps) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="flex items-center gap-2">
        <Activity className="h-4 w-4 text-muted-foreground" />
        <h3 className="text-sm font-semibold">Estado</h3>
        <HelpIcon label="Resumen operativo del tenant: backend, base de datos y estado de WA." />
      </div>
      {!runtimeIsConfigured ? (
        <div className="mt-4 rounded-lg border border-dashed border-border bg-muted px-3 py-3 text-sm text-muted-foreground">
          Este tenant aún no tiene runtime conectado. Lo útil por ahora es su identidad: Tenant ID y Subdominio.
        </div>
      ) : null}
      <div className="mt-4 grid gap-3 md:grid-cols-2">
        <div className={`rounded-lg border px-3 py-2 text-sm ${healthBadgeClass(status.runtime.backend.apiOk)}`}>
          API backend: {status.runtime.backend.apiOk === null ? "sin configurar" : status.runtime.backend.apiOk ? "ok" : "fallando"}
        </div>
        <div className={`rounded-lg border px-3 py-2 text-sm ${healthBadgeClass(status.runtime.backend.dbOk)}`}>
          DB backend: {status.runtime.backend.dbOk === null ? "sin configurar" : status.runtime.backend.dbOk ? "ok" : "fallando"}
        </div>
        <div className={`rounded-lg border px-3 py-2 text-sm ${status.runtime.waBackend.configured ? healthStyles.ok : healthStyles.unknown}`}>
          WA admin: {status.runtime.waBackend.configured ? "configurado" : "sin configurar"}
        </div>
        <div className="rounded-lg border border-border bg-input px-3 py-2 text-sm text-muted-foreground">
          Sesiones WA: {status.runtime.waBackend.sessions.length}
        </div>
      </div>
    </div>
  );
}
