import type { MasterTenantStatus } from "../../services/masterTenants.service";
import { CopyFieldRow } from "./CopyFieldRow";
import { HelpIcon } from "./HelpIcon";
import { formatDate } from "./helpers";

export type RuntimeUrlField = {
  label: string;
  value?: string | null;
  help: string;
};

export type TenantSummaryCardProps = {
  status: MasterTenantStatus;
  runtimeUrls: RuntimeUrlField[];
  phonesCount: number;
  sessionsCount: number;
  copiedKey: string | null;
  onCopy: (key: string, value?: string | null) => void;
};

export function TenantSummaryCard({
  status,
  runtimeUrls,
  phonesCount,
  sessionsCount,
  copiedKey,
  onCopy,
}: TenantSummaryCardProps) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <h3 className="text-sm font-semibold">Resumen</h3>
      {runtimeUrls.length > 0 ? (
        <>
          <p className="mt-1 text-xs text-muted-foreground">
            Runtime conectado. Estas son las URLs reales que usa este tenant.
          </p>
          <dl className="mt-4 grid gap-2 text-sm text-muted-foreground">
            {runtimeUrls.map((field) => (
              <CopyFieldRow
                key={field.label}
                label={field.label}
                value={field.value}
                copyKey={`${field.label.toLowerCase().replace(/\s+/g, "-")}-${status.tenant.id}`}
                copyLabel={`Copiar ${field.label.toLowerCase()}`}
                copiedKey={copiedKey}
                onCopy={onCopy}
                help={field.help}
              />
            ))}
          </dl>
        </>
      ) : (
        <div className="mt-3 rounded-xl border border-dashed border-border bg-muted px-4 py-4 text-sm text-foreground">
          <div className="flex items-center gap-2 font-semibold">
            <span className="inline-flex h-5 w-5 items-center justify-center rounded-full border border-border text-[10px] leading-none">
              i
            </span>
            Runtime pendiente
          </div>
          <p className="mt-2 text-sm text-muted-foreground">
            Este tenant todavía no tiene conectadas sus URLs de frontend, WebSocket ni WA. Por eso el bloque aparece vacío.
          </p>
        </div>
      )}

      <div className="mt-4 grid gap-2 text-sm text-muted-foreground">
        <div className="grid grid-cols-[minmax(0,7.5rem)_minmax(0,1fr)] gap-2 rounded-lg border border-border/60 bg-background/20 px-3 py-2">
          <span className="inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Teléfonos
            <HelpIcon label="Cantidad de teléfonos registrados para este tenant." />
          </span>
          <span className="font-medium text-foreground">{phonesCount}</span>
        </div>
        <div className="grid grid-cols-[minmax(0,7.5rem)_minmax(0,1fr)] gap-2 rounded-lg border border-border/60 bg-background/20 px-3 py-2">
          <span className="inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Sesiones
            <HelpIcon label="Sesiones WA registradas para este tenant." />
          </span>
          <span className="font-medium text-foreground">{sessionsCount}</span>
        </div>
        <div className="grid grid-cols-[minmax(0,7.5rem)_minmax(0,1fr)] gap-2 rounded-lg border border-border/60 bg-background/20 px-3 py-2">
          <span className="inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Actualizado
            <HelpIcon label="Fecha de la última actualización del tenant." />
          </span>
          <span className="font-medium text-foreground">{formatDate(status.tenant.updatedAt)}</span>
        </div>
      </div>
    </div>
  );
}
