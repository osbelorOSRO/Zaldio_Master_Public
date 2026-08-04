import type { RefObject } from "react";
import { Columns3 } from "lucide-react";
import { COLUMNS, type ColKey } from "../constants";

interface Props {
  colVisible: Record<ColKey, boolean>;
  showColPicker: boolean;
  onToggleShow: () => void;
  onToggleCol: (key: ColKey) => void;
  onResetCols: () => void;
  colPickerRef: RefObject<HTMLDivElement | null>;
}

export function LeadsColumnPicker({
  colVisible, showColPicker, onToggleShow, onToggleCol, onResetCols, colPickerRef,
}: Props) {
  return (
    <div className="flex items-center justify-end gap-3">
      <div className="relative" ref={colPickerRef}>
        <button
          type="button"
          onClick={onToggleShow}
          className={`inline-flex h-9 items-center gap-2 rounded-md border px-3 text-sm font-medium transition ${
            showColPicker
              ? "border-primary bg-secondary text-foreground"
              : "border-border text-muted-foreground hover:text-foreground hover:bg-input"
          }`}
        >
          <Columns3 size={14} />
          <span className="hidden sm:inline">Columnas</span>
        </button>
        {showColPicker && (
          <div className="absolute right-0 top-10 z-30 w-52 rounded-xl border border-border bg-card p-3 shadow-2xl">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Columnas visibles</p>
            <div className="space-y-1">
              {COLUMNS.map(({ key, label, locked }) => (
                <label
                  key={key}
                  className={`flex items-center gap-2.5 rounded-md px-2 py-1.5 text-sm transition ${
                    locked ? "cursor-default text-muted-foreground/50" : "cursor-pointer text-foreground hover:bg-muted"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={colVisible[key]}
                    disabled={locked}
                    onChange={() => onToggleCol(key)}
                    className="h-3.5 w-3.5 rounded accent-primary"
                  />
                  {label}
                </label>
              ))}
            </div>
            <button
              type="button"
              onClick={onResetCols}
              className="mt-3 w-full rounded-md border border-border py-1.5 text-xs text-muted-foreground transition hover:bg-muted hover:text-foreground"
            >
              Restablecer
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
