import { Columns3 } from "lucide-react";
import type { ColDef } from "@/hooks/useColumnVisibility";

interface Props<K extends string> {
  columns: readonly ColDef<K>[];
  colVisible: Record<K, boolean>;
  showPicker: boolean;
  pickerRef: React.RefObject<HTMLDivElement | null>;
  onToggle: (key: K) => void;
  onReset: () => void;
  onTogglePicker: () => void;
}

export function ColumnPicker<K extends string>({
  columns, colVisible, showPicker, pickerRef, onToggle, onReset, onTogglePicker,
}: Props<K>) {
  return (
    <div className="relative" ref={pickerRef}>
      <button
        type="button"
        onClick={onTogglePicker}
        className={`inline-flex h-9 items-center gap-2 rounded-lg border px-3 text-sm font-medium transition ${
          showPicker
            ? "border-primary bg-secondary text-foreground"
            : "border-border bg-input text-muted-foreground hover:bg-card hover:text-foreground"
        }`}
        title="Elegir columnas visibles"
      >
        <Columns3 size={14} />
        <span className="hidden sm:inline">Columnas</span>
      </button>

      {showPicker && (
        <div className="absolute right-0 top-11 z-30 w-52 rounded-xl border border-border bg-card p-3 shadow-2xl">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Columnas visibles
          </p>
          <div className="space-y-1">
            {columns.map(({ key, label, locked }) => (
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
                  checked={colVisible[key] ?? false}
                  disabled={locked}
                  onChange={() => onToggle(key)}
                  className="h-3.5 w-3.5 accent-primary"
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
