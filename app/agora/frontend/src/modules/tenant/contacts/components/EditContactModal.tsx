import { FormEvent } from "react";
import { Ban, Loader2, ShieldCheck, X } from "lucide-react";
import type { MetaInboxDirectoryContact } from "@/types/metaInbox";
import { ErrorBanner } from "@/components/ErrorBanner";
import { fieldCls, type EditContactForm } from "../constants";
import { compactId } from "../utils";

interface Props {
  contact: MetaInboxDirectoryContact;
  form: EditContactForm;
  saving: boolean;
  error: string | null;
  blockingWa: "block" | "unblock" | null;
  blockFeedback: string | null;
  onClose: () => void;
  onFieldChange: (patch: Partial<EditContactForm>) => void;
  onSubmit: (e: FormEvent) => void;
  onBlock: (action: "block" | "unblock") => void;
}

export function EditContactModal({
  contact,
  form,
  saving,
  error,
  blockingWa,
  blockFeedback,
  onClose,
  onFieldChange,
  onSubmit,
  onBlock,
}: Props) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/90 p-4">
      <form
        onSubmit={onSubmit}
        className="w-full max-w-lg rounded-xl border border-border bg-card p-5 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-foreground">Editar contacto</h2>
            <p className="mt-1 font-mono text-xs text-muted-foreground">{compactId(contact)}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-border text-muted-foreground transition hover:bg-muted hover:text-foreground"
            aria-label="Cerrar"
          >
            <X size={15} />
          </button>
        </div>

        <ErrorBanner message={error} className="mt-3 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive" />

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <input value={form.displayName ?? ""} onChange={(e) => onFieldChange({ displayName: e.target.value })} placeholder="Nombre para mostrar" aria-label="Nombre para mostrar" className={fieldCls + " sm:col-span-2"} />
          <input value={form.firstName ?? ""}   onChange={(e) => onFieldChange({ firstName: e.target.value })}   placeholder="Nombre"              aria-label="Nombre"              className={fieldCls} />
          <input value={form.lastName ?? ""}    onChange={(e) => onFieldChange({ lastName: e.target.value })}    placeholder="Apellido"            aria-label="Apellido"            className={fieldCls} />
          <input value={form.phone ?? ""}       onChange={(e) => onFieldChange({ phone: e.target.value })}       placeholder="Teléfono"            aria-label="Teléfono"            className={fieldCls} />
          <input value={form.email ?? ""}       onChange={(e) => onFieldChange({ email: e.target.value })}       placeholder="Email"               aria-label="Email"               className={fieldCls} />
          <input value={form.rut ?? ""}         onChange={(e) => onFieldChange({ rut: e.target.value })}         placeholder="RUT"                 aria-label="RUT"                 className={fieldCls} />
          <input value={form.city ?? ""}        onChange={(e) => onFieldChange({ city: e.target.value })}        placeholder="Ciudad"              aria-label="Ciudad"              className={fieldCls} />
          <input value={form.address ?? ""}     onChange={(e) => onFieldChange({ address: e.target.value })}     placeholder="Dirección"           aria-label="Dirección"           className={fieldCls + " sm:col-span-2"} />
          <input value={form.region ?? ""}      onChange={(e) => onFieldChange({ region: e.target.value })}      placeholder="Región"              aria-label="Región"              className={fieldCls + " sm:col-span-2"} />
          <textarea value={form.notes ?? ""} onChange={(e) => onFieldChange({ notes: e.target.value })} placeholder="Notas" aria-label="Notas" rows={3} className="w-full rounded-md border border-border bg-input px-3 py-2.5 text-sm text-foreground outline-none placeholder:text-muted-foreground focus:border-border transition sm:col-span-2" />
        </div>

        {contact.objectType === "WHATSAPP" && (
          <div className="mt-4 space-y-2">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => void onBlock("block")}
                disabled={!!blockingWa}
                className="flex flex-1 items-center justify-center gap-2 rounded-md border border-border bg-muted px-3 py-2 text-sm font-bold text-foreground hover:bg-input disabled:cursor-not-allowed disabled:opacity-60 transition"
              >
                <Ban size={14} />
                {blockingWa === "block" ? "Bloqueando..." : "Bloquear"}
              </button>
              <button
                type="button"
                onClick={() => void onBlock("unblock")}
                disabled={!!blockingWa}
                className="flex flex-1 items-center justify-center gap-2 rounded-md border border-border bg-muted px-3 py-2 text-sm font-bold text-foreground hover:bg-input disabled:cursor-not-allowed disabled:opacity-60 transition"
              >
                <ShieldCheck size={14} />
                {blockingWa === "unblock" ? "Desbloqueando..." : "Desbloquear"}
              </button>
            </div>
            {blockFeedback && (
              <p className="rounded-md border border-border bg-input px-3 py-1.5 text-xs text-muted-foreground">
                {blockFeedback}
              </p>
            )}
          </div>
        )}

        <div className="mt-4 flex justify-end gap-3">
          <button type="button" onClick={onClose} className="h-9 rounded-md border border-border px-4 text-sm font-medium text-muted-foreground transition hover:bg-muted hover:text-foreground">
            Cancelar
          </button>
          <button type="submit" disabled={saving} className="inline-flex h-9 items-center gap-2 rounded-md bg-primary px-4 text-sm font-bold text-primary-foreground transition hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-60">
            {saving && <Loader2 size={14} className="animate-spin" />}
            Guardar
          </button>
        </div>
      </form>
    </div>
  );
}
