import { FormEvent, useState } from "react";
import { createWhatsappContact } from "@/services/metaInbox.service";
import type { CreateWhatsappContactInput } from "@/types/metaInbox";
import { emptyCreateForm } from "../constants";

interface Options {
  onCreated: () => void;
  /** El error se muestra en el banner superior de la página, compartido con el listado. */
  setError: (message: string | null) => void;
}

/** Estado y submit del modal "Nuevo contacto WhatsApp". */
export function useCreateContactForm({ onCreated, setError }: Options) {
  const [showCreate, setShowCreate] = useState(false);
  const [createForm, setCreateForm] = useState<CreateWhatsappContactInput>(emptyCreateForm);
  const [saving, setSaving]         = useState(false);

  const open  = () => setShowCreate(true);
  const close = () => setShowCreate(false);

  const updateField = (patch: Partial<CreateWhatsappContactInput>) => {
    setCreateForm((f) => ({ ...f, ...patch }));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await createWhatsappContact({
        ...createForm,
        phone:       createForm.phone.trim(),
        displayName: createForm.displayName?.trim() || undefined,
        email:       createForm.email?.trim()       || undefined,
        rut:         createForm.rut?.trim()         || undefined,
        city:        createForm.city?.trim()        || undefined,
        notes:       createForm.notes?.trim()       || undefined,
      });
      setShowCreate(false);
      setCreateForm(emptyCreateForm);
      onCreated();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "No se pudo crear el contacto.");
    } finally {
      setSaving(false);
    }
  };

  return { showCreate, open, close, createForm, updateField, saving, handleSubmit };
}
