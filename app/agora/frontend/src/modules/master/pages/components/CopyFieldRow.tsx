import { Check, Copy } from "lucide-react";
import { HelpIcon } from "./HelpIcon";

export type CopyFieldRowProps = {
  label: string;
  value?: string | null;
  copyKey: string;
  copyLabel: string;
  copiedKey: string | null;
  onCopy: (key: string, value?: string | null) => void;
  help?: string;
};

export function CopyFieldRow({ label, value, copyKey, copyLabel, copiedKey, onCopy, help }: CopyFieldRowProps) {
  return (
    <div className="grid grid-cols-[minmax(0,7.5rem)_minmax(0,1fr)_auto] items-center gap-2 rounded-lg border border-border/60 bg-background/20 px-3 py-2">
      <span className="inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {label}
        {help ? <HelpIcon label={help} /> : null}
      </span>
      <span className="min-w-0 truncate font-medium text-foreground">{value || "—"}</span>
      <button
        type="button"
        onClick={() => onCopy(copyKey, value)}
        className="inline-flex items-center justify-center rounded-full border border-border p-1.5 text-muted-foreground transition hover:bg-input hover:text-foreground"
        title={copyLabel}
        aria-label={copyLabel}
      >
        {copiedKey === copyKey ? <Check className="h-3.5 w-3.5 text-foreground" /> : <Copy className="h-3.5 w-3.5" />}
      </button>
    </div>
  );
}
