import { FormEvent } from "react";
import { Loader2, Plus, X } from "lucide-react";
import type { CreateWhatsappContactInput } from "@/types/metaInbox";
import { fieldCls } from "../constants";

interface Props {
  form: CreateWhatsappContactInput;
  saving: boolean;
  onClose: () => void;
  onFieldChange: (patch: Partial<CreateWhatsappContactInput>) => void;
  onSubmit: (e: FormEvent) => void;
}

export function CreateContactModal({ form, saving, onClose, onFieldChange, onSubmit }: Props) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/90 p-4">
      <form
        onSubmit={onSubmit}
        className="w-full max-w-lg rounded-xl border border-border bg-card p-5 shadow-2xl"
      >
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-foreground">Nuevo contacto WhatsApp</h2>
            <p className="mt-1 text-xs text-muted-foreground">Crea una identidad Baileys para mensajería.</p>
          </div>
          <button type="button" onClick={onClose} className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-border text-muted-foreground transition hover:bg-muted hover:text-foreground" aria-label="Cerrar">
            <X size={15} />
          </button>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <input value={form.phone}             onChange={(e) => onFieldChange({ phone: e.target.value })}       placeholder="Teléfono con código país *" aria-label="Teléfono con código país" required className={fieldCls + " sm:col-span-2"} />
          <input value={form.displayName ?? ""} onChange={(e) => onFieldChange({ displayName: e.target.value })} placeholder="Nombre"                           aria-label="Nombre"                           className={fieldCls + " sm:col-span-2"} />
          <input value={form.rut ?? ""}         onChange={(e) => onFieldChange({ rut: e.target.value })}         placeholder="RUT"                              aria-label="RUT"                              className={fieldCls} />
          <input value={form.city ?? ""}        onChange={(e) => onFieldChange({ city: e.target.value })}        placeholder="Ciudad"                           aria-label="Ciudad"                           className={fieldCls} />
          <input value={form.email ?? ""}       onChange={(e) => onFieldChange({ email: e.target.value })}       placeholder="Email"                            aria-label="Email"                            className={fieldCls + " sm:col-span-2"} />
          <textarea value={form.notes ?? ""} onChange={(e) => onFieldChange({ notes: e.target.value })} placeholder="Notas" aria-label="Notas" rows={3} className="w-full rounded-md border border-border bg-input px-3 py-2.5 text-sm text-foreground outline-none placeholder:text-muted-foreground focus:border-border transition sm:col-span-2" />
        </div>

        <div className="mt-4 flex justify-end gap-3">
          <button type="button" onClick={onClose} className="h-9 rounded-md border border-border px-4 text-sm font-medium text-muted-foreground transition hover:bg-muted hover:text-foreground">
            Cancelar
          </button>
          <button type="submit" disabled={saving} className="inline-flex h-9 items-center gap-2 rounded-md bg-primary px-4 text-sm font-bold text-primary-foreground transition hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-60">
            {saving ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
            Crear contacto
          </button>
        </div>
      </form>
    </div>
  );
}
