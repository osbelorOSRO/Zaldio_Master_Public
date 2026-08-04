import { Save } from "lucide-react";
import { ErrorBanner } from "./ErrorBanner";

interface SaveBarProps {
  error: string | null;
  saving: boolean;
  disabled: boolean;
  onSave: () => void;
  label?: string;
  savingLabel?: string;
}

/** Pie de formulario administrativo: banner de error + botón guardar/saving. */
export function SaveBar({ error, saving, disabled, onSave, label = "Guardar", savingLabel = "Guardando..." }: SaveBarProps) {
  return (
    <>
      <ErrorBanner message={error} className="rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive" />

      <button
        type="button"
        onClick={onSave}
        disabled={disabled}
        className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
      >
        <Save size={16} />
        {saving ? savingLabel : label}
      </button>
    </>
  );
}
