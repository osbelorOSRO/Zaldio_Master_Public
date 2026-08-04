import { useEffect, useId, useRef, useState } from "react";
import { Eye, EyeOff, Pencil, Save, X } from "lucide-react";
import type { SessionField } from "../fcaShared";

export function ConfigField({
  label,
  fieldKey,
  value,
  onSave,
  onReveal,
  readOnly = false,
  sensitive = false,
  multiline = false,
  hint,
}: {
  label: string;
  fieldKey: SessionField;
  value: string | null | undefined;
  onSave: (key: SessionField, val: string) => Promise<void>;
  onReveal?: (key: SessionField) => Promise<string | null>;
  readOnly?: boolean;
  sensitive?: boolean;
  multiline?: boolean;
  hint?: string;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [showValue, setShowValue] = useState(false);
  const [revealedValue, setRevealedValue] = useState<string | null>(null);
  const [revealing, setRevealing] = useState(false);
  const fieldId = useId();
  const inputRef = useRef<HTMLInputElement | HTMLTextAreaElement>(null);

  const displayValue = value ?? "";

  useEffect(() => {
    if (editing) inputRef.current?.focus();
  }, [editing]);

  const handleReveal = async () => {
    if (showValue) {
      setShowValue(false);
      setRevealedValue(null);
      return;
    }
    if (revealedValue) {
      setShowValue(true);
      return;
    }
    if (!onReveal) return;
    setRevealing(true);
    try {
      const val = await onReveal(fieldKey);
      setRevealedValue(val ?? "");
      setShowValue(true);
    } finally {
      setRevealing(false);
    }
  };

  const handleSave = async () => {
    if (!draft.trim()) return;
    setSaving(true);
    try {
      await onSave(fieldKey, draft.trim());
      setEditing(false);
      setDraft("");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="py-3 border-b border-border last:border-0">
      <label htmlFor={fieldId} className="block text-[10px] font-medium uppercase tracking-[0.18em] text-muted-foreground mb-1">{label}</label>
      {hint && !editing && (
        <p className="text-[10px] text-muted-foreground mb-1">{hint}</p>
      )}
      {editing ? (
        <div className="flex flex-col gap-2 mt-1">
          {multiline ? (
            <textarea
              id={fieldId}
              ref={inputRef as React.RefObject<HTMLTextAreaElement>}
              className="w-full rounded border border-border bg-input px-3 py-1.5 text-xs text-foreground focus:outline-none focus:border-primary font-mono resize-y min-h-[120px]"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Pega el JSON del AppState aquí..."
            />
          ) : (
            <input
              id={fieldId}
              ref={inputRef as React.RefObject<HTMLInputElement>}
              className="flex-1 rounded border border-border bg-input px-3 py-1.5 text-xs text-foreground focus:outline-none focus:border-primary"
              type={sensitive ? "password" : "text"}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={sensitive ? "Ingresa el nuevo valor" : displayValue || "—"}
            />
          )}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleSave}
              disabled={saving || !draft.trim()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-[11px] font-medium text-foreground hover:bg-input disabled:opacity-40 transition"
            >
              <Save size={12} /> {saving ? "..." : "Guardar"}
            </button>
            <button aria-label="Cancelar edición" type="button" onClick={() => { setEditing(false); setDraft(""); }} className="text-muted-foreground hover:text-foreground">
              <X size={14} />
            </button>
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-2 mt-1">
          <div className={`flex-1 rounded border border-border bg-input px-3 py-1.5 text-xs text-secondary-foreground min-h-[30px] ${multiline ? "font-mono break-all" : ""}`}>
            {sensitive
              ? showValue
                ? (revealedValue || <span className="text-muted-foreground">No configurado</span>)
                : (displayValue || <span className="text-muted-foreground">No configurado</span>)
              : (displayValue || <span className="text-muted-foreground">No configurado</span>)
            }
          </div>
          {sensitive && displayValue && onReveal && (
            <button type="button" onClick={handleReveal} disabled={revealing} className="text-muted-foreground hover:text-foreground disabled:opacity-40">
              {revealing ? <span className="text-[10px]">...</span> : showValue ? <EyeOff size={14} /> : <Eye size={14} />}
            </button>
          )}
          {!readOnly && (
            <button aria-label="Editar configuración" type="button" onClick={() => { setDraft(""); setEditing(true); }} className="text-muted-foreground hover:text-foreground">
              <Pencil size={13} />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
