import { Activity } from "lucide-react";
import type { MasterTenantSession } from "../../services/masterTenants.service";
import { HelpIcon } from "./HelpIcon";
import { TenantSessionCard } from "./TenantSessionCard";

export type TenantSessionsListProps = {
  sessions: MasterTenantSession[];
  fallbackTenantId: string;
  onAction: (sessionId: string, command: "start" | "restart" | "logout" | "delete") => void;
};

export function TenantSessionsList({ sessions, fallbackTenantId, onAction }: TenantSessionsListProps) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="flex items-center gap-2">
        <Activity className="h-4 w-4 text-muted-foreground" />
        <h3 className="text-sm font-semibold">Sesiones WA</h3>
        <HelpIcon label="Sesiones registradas para este tenant y sus acciones de arranque, reinicio o cierre." />
      </div>
      <div className="mt-4 space-y-3">
        {sessions.length === 0 ? (
          <div className="rounded-lg border border-border bg-muted px-3 py-3 text-sm text-muted-foreground">
            No hay sesiones registradas para este tenant.
          </div>
        ) : (
          sessions.map((session) => (
            <TenantSessionCard
              key={session.sessionId}
              session={session}
              fallbackTenantId={fallbackTenantId}
              onAction={onAction}
            />
          ))
        )}
      </div>
    </div>
  );
}
