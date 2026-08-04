import { useEffect, useId, useRef, useState } from "react";
import { Pencil, Save, X } from "lucide-react";

export function UrlField({
  label,
  value,
  placeholder,
  onSave,
}: {
  label: string;
  value: string | null;
  placeholder: string;
  onSave: (val: string | null) => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);

  const handleEdit = () => {
    setDraft(value ?? "");
    setEditing(true);
  };

  useEffect(() => {
    if (editing) inputRef.current?.focus();
  }, [editing]);

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSave(draft.trim() || null);
      setEditing(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="py-3 border-b border-border last:border-0">
      <label htmlFor={inputId} className="block text-[10px] font-medium uppercase tracking-[0.18em] text-muted-foreground mb-1">
        {label}
      </label>
      {editing ? (
        <div className="flex items-center gap-2 mt-1">
          <input
            id={inputId}
            ref={inputRef}
            className="flex-1 rounded border border-border bg-input px-3 py-1.5 text-xs text-foreground focus:outline-none focus:border-primary font-mono"
            type="url"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={placeholder}
          />
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-[11px] font-medium text-foreground hover:bg-input disabled:opacity-40 transition"
          >
            <Save size={12} /> {saving ? "..." : "Guardar"}
          </button>
          <button aria-label="Cancelar edición"
            type="button"
            onClick={() => setEditing(false)}
            className="text-muted-foreground hover:text-foreground"
          >
            <X size={14} />
          </button>
        </div>
      ) : (
        <div className="flex items-center gap-2 mt-1">
          <div className="flex-1 rounded border border-border bg-input px-3 py-1.5 text-xs font-mono text-secondary-foreground min-h-[30px] break-all">
            {value || <span className="text-muted-foreground">No configurado — usa el env var como fallback</span>}
          </div>
          <button aria-label="Editar configuración"
            type="button"
            onClick={handleEdit}
            className="text-muted-foreground hover:text-primary"
          >
            <Pencil size={13} />
          </button>
        </div>
      )}
    </div>
  );
}
