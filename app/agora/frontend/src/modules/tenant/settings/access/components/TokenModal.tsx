import { Check, Copy } from "lucide-react";
import type { ModalToken } from "./helpers";

interface Props {
  modal: ModalToken;
  copiado: boolean;
  onCopy: () => void;
  onClose: () => void;
}

export function TokenModal({ modal, copiado, onCopy, onClose }: Props) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm">
      <div className="w-full max-w-sm rounded-xl border border-border bg-card p-6 shadow-2xl space-y-3">
        <h3 className="text-xs font-bold uppercase tracking-[0.22em] text-primary">{modal.titulo}</h3>
        <p className="text-xs text-muted-foreground">Comparte este código con el usuario. Expira el {modal.expira}.</p>
        <div className="flex items-center gap-2 rounded-xl border border-border bg-background px-3 py-2">
          <span className="font-mono text-lg font-bold tracking-widest text-foreground flex-1">{modal.token}</span>
          <button aria-label="Copiar código" type="button" onClick={onCopy} className="text-muted-foreground hover:text-primary transition-colors" title="Copiar código">
            {copiado ? <Check size={18} className="text-foreground" /> : <Copy size={18} />}
          </button>
        </div>
        <p className="text-xs text-muted-foreground">Este código se muestra una sola vez. No se puede recuperar después de cerrar esta ventana.</p>
        <div className="flex justify-end pt-1">
          <button type="button" onClick={onClose} className="rounded-xl border border-border bg-input px-4 py-1.5 text-sm font-bold text-foreground hover:border-primary hover:text-primary transition">
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
}
