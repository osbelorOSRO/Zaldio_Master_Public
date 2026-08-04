import { Search } from "lucide-react";
import type { ColKey } from "../constants";
import { ColumnPicker } from "./ColumnPicker";

interface Props {
  searchInput: string;
  onSearchChange: (value: string) => void;
  colVisible: Record<ColKey, boolean>;
  onToggleCol: (key: ColKey) => void;
  onResetCols: () => void;
}

export function AgendaToolbar({ searchInput, onSearchChange, colVisible, onToggleCol, onResetCols }: Props) {
  return (
    <div className="flex items-center gap-3 py-3">
      <div className="relative flex-1 max-w-md">
        <Search className="pointer-events-none absolute left-3 top-[11px] h-4 w-4 text-muted-foreground" />
        <input
          type="text"
          value={searchInput}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Buscar nombre, teléfono, RUT, email o actor id..."
          aria-label="Buscar contacto"
          className="h-10 w-full rounded-md border border-border bg-input pl-9 pr-4 text-sm text-foreground outline-none placeholder:text-muted-foreground focus:border-border transition"
        />
      </div>

      <ColumnPicker colVisible={colVisible} onToggle={onToggleCol} onReset={onResetCols} />
    </div>
  );
}
