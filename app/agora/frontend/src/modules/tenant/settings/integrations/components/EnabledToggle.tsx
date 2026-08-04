import { useState } from "react";

export function EnabledToggle({
  value,
  onToggle,
}: {
  value: boolean | null | undefined;
  onToggle: (next: boolean) => Promise<void>;
}) {
  const [saving, setSaving] = useState(false);
  const isEnabled = value === true;

  const handleToggle = async () => {
    setSaving(true);
    try {
      await onToggle(!isEnabled);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="py-3 border-b border-border">
      <span className="block text-[10px] font-medium uppercase tracking-[0.18em] text-muted-foreground mb-2">
        Estado de la sesión
      </span>
      <button
        type="button"
        onClick={handleToggle}
        disabled={saving}
        aria-label="Estado de la sesión"
        aria-pressed={isEnabled}
        className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors disabled:opacity-40 ${
          isEnabled ? "bg-primary" : "bg-muted"
        }`}
      >
        <span className={`inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform shadow ${isEnabled ? "translate-x-4" : "translate-x-1"}`} />
      </button>
      <span className="ml-2 text-xs text-muted-foreground">{isEnabled ? "Habilitada" : "Deshabilitada"}</span>
    </div>
  );
}
