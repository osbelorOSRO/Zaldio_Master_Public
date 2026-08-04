import { CirclePlus, Search } from "lucide-react";
import { ColumnPicker } from "@/components/ColumnPicker";
import { COLUMNS, type ColKey } from "./helpers";

interface Props {
  search: string;
  onSearchChange: (value: string) => void;
  onAgregar: () => void;
  colVisible: Record<ColKey, boolean>;
  showPicker: boolean;
  pickerRef: React.RefObject<HTMLDivElement | null>;
  onToggleCol: (key: ColKey) => void;
  onResetCols: () => void;
  onTogglePicker: () => void;
}

export function UsuariosToolbar({
  search, onSearchChange, onAgregar, colVisible, showPicker, pickerRef, onToggleCol, onResetCols, onTogglePicker,
}: Props) {
  return (
    <>
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Usuarios</h1>
          <p className="mt-2 text-sm text-muted-foreground">Gestión de cuentas, roles y acceso al panel.</p>
        </div>
        <button
          type="button"
          onClick={onAgregar}
          className="flex items-center gap-2 rounded-xl border border-border bg-muted px-4 py-2 text-sm font-medium text-muted-foreground transition hover:bg-muted/80 hover:text-foreground"
        >
          <CirclePlus size={15} />
          Agregar
        </button>
      </div>

      <div className="flex items-center gap-3 mb-4">
        <div className="relative flex-1 max-w-xs">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
          <input
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Buscar usuario..."
            className="h-9 w-full rounded-lg border border-border bg-input pl-9 pr-3 text-sm text-foreground outline-none placeholder:text-muted-foreground focus:border-border transition"
            aria-label="Buscar usuario"
          />
        </div>
        <ColumnPicker
          columns={COLUMNS}
          colVisible={colVisible}
          showPicker={showPicker}
          pickerRef={pickerRef}
          onToggle={onToggleCol}
          onReset={onResetCols}
          onTogglePicker={onTogglePicker}
        />
      </div>
    </>
  );
}
