import { useEffect, useRef, useState } from "react";
import { Columns3 } from "lucide-react";
import { COLUMNS, type ColKey } from "../constants";

interface Props {
  colVisible: Record<ColKey, boolean>;
  onToggle: (key: ColKey) => void;
  onReset: () => void;
}

export function ColumnPicker({ colVisible, onToggle, onReset }: Props) {
  const [showColPicker, setShowColPicker] = useState(false);
  const colPickerRef = useRef<HTMLDivElement>(null);

  // Cerrar el picker al hacer clic fuera
  useEffect(() => {
    if (!showColPicker) return;
    const handler = (e: MouseEvent) => {
      if (colPickerRef.current && !colPickerRef.current.contains(e.target as Node)) {
        setShowColPicker(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [showColPicker]);

  return (
    <div className="relative" ref={colPickerRef}>
      <button
        type="button"
        onClick={() => setShowColPicker((v) => !v)}
        className={`inline-flex h-10 items-center gap-2 rounded-md border px-3 text-sm font-medium transition ${
          showColPicker
            ? "border-primary bg-secondary text-foreground"
            : "border-border text-muted-foreground hover:text-foreground hover:bg-input"
        }`}
        title="Elegir columnas visibles"
      >
        <Columns3 size={15} />
        <span className="hidden sm:inline">Columnas</span>
      </button>

      {showColPicker && (
        <div className="absolute right-0 top-12 z-30 w-52 rounded-xl border border-border bg-card p-3 shadow-2xl">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Columnas visibles
          </p>
          <div className="space-y-1">
            {COLUMNS.map(({ key, label, locked }) => (
              <label
                key={key}
                className={`flex items-center gap-2.5 rounded-md px-2 py-1.5 text-sm transition ${
                  locked
                    ? "cursor-default text-muted-foreground/50"
                    : "cursor-pointer text-foreground hover:bg-muted"
                }`}
              >
                <input
                  type="checkbox"
                  checked={colVisible[key]}
                  disabled={locked}
                  onChange={() => onToggle(key)}
                  className="h-3.5 w-3.5 rounded accent-primary"
                />
                {label}
              </label>
            ))}
          </div>
          <button
            type="button"
            onClick={onReset}
            className="mt-3 w-full rounded-md border border-border py-1.5 text-xs text-muted-foreground transition hover:bg-muted hover:text-foreground"
          >
            Restablecer
          </button>
        </div>
      )}
    </div>
  );
}
