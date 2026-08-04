import { ExternalLink, PlayCircle, Power, RotateCcw, Trash2 } from "lucide-react";
import type { MasterTenantSession } from "../../services/masterTenants.service";
import { extractSessionRuntimePhone } from "./helpers";

export type TenantSessionCardProps = {
  session: MasterTenantSession;
  fallbackTenantId: string;
  onAction: (sessionId: string, command: "start" | "restart" | "logout" | "delete") => void;
};

export function TenantSessionCard({ session, fallbackTenantId, onAction }: TenantSessionCardProps) {
  return (
    <article className="rounded-lg border border-border bg-muted p-3">
      <div className="flex flex-col gap-3 xl:flex-row xl:items-start xl:justify-between">
        <div className="space-y-1 text-sm">
          <div className="font-medium text-foreground">{session.sessionId}</div>
          {session.isDefault ? (
            <div className="inline-flex rounded-full border border-border bg-muted px-2 py-0.5 text-[11px] font-medium text-foreground">
              Predeterminada
            </div>
          ) : null}
          <div className="text-muted-foreground">
            fase: {session.phase || "—"} · started: {session.started ? "sí" : "no"}
          </div>
          <div className="text-muted-foreground">
            teléfono: {session.linkedPhone || extractSessionRuntimePhone(session) || "—"}
            {session.linkedPhoneLabel ? ` · ${session.linkedPhoneLabel}` : ""}
          </div>
          <div className="text-muted-foreground">
            authFolder: {session.authFolder || "—"}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() =>
              window.open(
                `/master/wa-control?tenantId=${encodeURIComponent(session.tenantId ?? fallbackTenantId ?? "")}&sessionId=${encodeURIComponent(session.sessionId)}`,
                "_blank",
                "noopener,noreferrer",
              )
            }
            className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm hover:bg-input"
          >
            <ExternalLink className="h-4 w-4" />
            Abrir WA
          </button>
          <button
            type="button"
            onClick={() => onAction(session.sessionId, "start")}
            className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm hover:bg-input"
          >
            <PlayCircle className="h-4 w-4" />
            Start
          </button>
          <button
            type="button"
            onClick={() => onAction(session.sessionId, "restart")}
            className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm hover:bg-input"
          >
            <RotateCcw className="h-4 w-4" />
            Restart
          </button>
          <button
            type="button"
            onClick={() => onAction(session.sessionId, "logout")}
            className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm text-foreground hover:bg-input"
          >
            <Power className="h-4 w-4" />
            Logout
          </button>
          {!session.isDefault ? (
            <button
              type="button"
              onClick={() => onAction(session.sessionId, "delete")}
              className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm text-destructive hover:bg-input"
            >
              <Trash2 className="h-4 w-4" />
              Eliminar
            </button>
          ) : null}
        </div>
      </div>
    </article>
  );
}
