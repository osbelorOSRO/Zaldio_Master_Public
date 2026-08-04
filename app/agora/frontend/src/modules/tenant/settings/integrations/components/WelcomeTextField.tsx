import { useEffect, useId, useRef, useState } from "react";
import { Pencil, Save, X } from "lucide-react";

export function WelcomeTextField({
  value,
  onSave,
}: {
  value: string | null;
  onSave: (val: string | null) => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const textareaId = useId();
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const handleEdit = () => {
    setDraft(value ?? "");
    setEditing(true);
  };

  useEffect(() => {
    if (editing) textareaRef.current?.focus();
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
      <label htmlFor={textareaId} className="block text-[10px] font-medium uppercase tracking-[0.18em] text-muted-foreground mb-1">
        Texto del saludo
      </label>
      <p className="text-[10px] text-muted-foreground mb-2">
        Vacío = usa el texto por defecto del sistema.
      </p>
      {editing ? (
        <div className="flex flex-col gap-2 mt-1">
          <textarea
            id={textareaId}
            ref={textareaRef}
            className="w-full rounded border border-border bg-input px-3 py-2 text-xs text-foreground focus:outline-none focus:border-primary resize-y min-h-[100px]"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Escribe el mensaje de bienvenida..."
          />
          <div className="flex items-center gap-2">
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
        </div>
      ) : (
        <div className="flex items-start gap-2 mt-1">
          <div className="flex-1 rounded border border-border bg-input px-3 py-2 text-xs text-secondary-foreground min-h-[60px] whitespace-pre-wrap break-words">
            {value || (
              <span className="text-muted-foreground italic">Texto por defecto del sistema</span>
            )}
          </div>
          <button aria-label="Editar configuración"
            type="button"
            onClick={handleEdit}
            className="text-muted-foreground hover:text-primary mt-1"
          >
            <Pencil size={13} />
          </button>
        </div>
      )}
    </div>
  );
}
