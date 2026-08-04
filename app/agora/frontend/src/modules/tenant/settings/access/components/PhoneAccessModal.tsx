import { Save } from "lucide-react";
import type { Usuario, UsuarioPhoneAccess } from "@/modules/tenant/settings/access/types/usuario";
import { INPUT_CLS, type PhoneAccessRow } from "./helpers";

interface Props {
  user: Usuario;
  items: PhoneAccessRow[];
  loading: boolean;
  saving: boolean;
  onClose: () => void;
  onUpdateItem: (index: number, patch: Partial<UsuarioPhoneAccess>) => void;
  onAddItem: () => void;
  onRemoveItem: (index: number) => void;
  onSave: () => void;
}

export function PhoneAccessModal({
  user, items, loading, saving, onClose, onUpdateItem, onAddItem, onRemoveItem, onSave,
}: Props) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm">
      <div className="w-full max-w-xl rounded-xl border border-border bg-card p-6 shadow-2xl space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="text-sm font-bold uppercase tracking-[0.22em] text-primary">
              Números permitidos
            </h3>
            <p className="mt-1 text-sm text-foreground">{user.username}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-border px-3 py-1 text-sm text-muted-foreground hover:text-foreground"
          >
            Cerrar
          </button>
        </div>

        <div className="space-y-2">
          {loading ? (
            <div className="text-sm text-muted-foreground">Cargando...</div>
          ) : items.length === 0 ? (
            <div className="text-sm text-muted-foreground">Sin números asignados</div>
          ) : (
            items.map((item, index) => (
              <div key={item._uiKey} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] gap-2">
                <input
                  value={item.phone}
                  onChange={(e) => onUpdateItem(index, { phone: e.target.value })}
                  placeholder="56911111111"
                  className={INPUT_CLS}
                  aria-label="Número de teléfono"
                />
                <input
                  value={item.label || ""}
                  onChange={(e) => onUpdateItem(index, { label: e.target.value })}
                  placeholder="Etiqueta"
                  className={INPUT_CLS}
                  aria-label="Etiqueta del número"
                />
                <button
                  type="button"
                  onClick={() => onRemoveItem(index)}
                  className="rounded-lg border border-border px-3 py-1 text-sm text-destructive hover:text-destructive"
                >
                  Quitar
                </button>
              </div>
            ))
          )}
        </div>

        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onAddItem}
            className="rounded-lg border border-border px-3 py-2 text-sm text-muted-foreground hover:text-foreground"
          >
            Agregar número
          </button>
          <button
            type="button"
            onClick={onSave}
            disabled={loading || saving}
            className="inline-flex items-center gap-2 rounded-lg border border-border bg-input px-4 py-2 text-sm font-medium text-foreground disabled:opacity-60"
          >
            <Save size={15} />
            {saving ? "Guardando..." : "Guardar"}
          </button>
        </div>
      </div>
    </div>
  );
}
