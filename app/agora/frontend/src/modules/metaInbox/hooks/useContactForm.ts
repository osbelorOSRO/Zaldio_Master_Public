import { useState } from "react";
import { updateMetaInboxContact } from "@/services/metaInbox.service";
import type { MetaInboxContactUpdate, MetaInboxThread } from "@/types/metaInbox";
import type { InboxRealtimePayload } from "../types";

const EMPTY_FORM: MetaInboxContactUpdate = {
  displayName: "",
  firstName: "",
  lastName: "",
  phone: "",
  rut: "",
  address: "",
  email: "",
  notes: "",
  city: "",
  region: "",
  comuna: "",
};

type ContactDraft = {
  sessionId: string;
  value: MetaInboxContactUpdate;
};

type ContactFormUpdate =
  | Partial<MetaInboxContactUpdate>
  | ((prev: MetaInboxContactUpdate) => MetaInboxContactUpdate);

const mapThreadToContactForm = (thread: MetaInboxThread | null): MetaInboxContactUpdate => {
  if (!thread) return EMPTY_FORM;
  return {
    displayName: thread.displayName || "",
    firstName: thread.firstName || "",
    lastName: thread.lastName || "",
    phone: thread.phone || "",
    rut: thread.rut || "",
    address: thread.address || "",
    email: thread.email || "",
    notes: thread.notes || "",
    city: thread.city || "",
    region: thread.region || "",
    comuna: thread.comuna || "",
  };
};

export function useContactForm(
  selectedThread: MetaInboxThread | null,
  mergeThread: (payload: InboxRealtimePayload) => void,
) {
  const [contactDraft, setContactDraft] = useState<ContactDraft | null>(null);
  const [savingContact, setSavingContact] = useState(false);
  const [contactError, setContactError] = useState<string | null>(null);

  const contactForm =
    contactDraft && contactDraft.sessionId === selectedThread?.sessionId
      ? contactDraft.value
      : mapThreadToContactForm(selectedThread);

  const setContactForm = (update: ContactFormUpdate) => {
    if (!selectedThread?.sessionId) return;
    setContactDraft((prev) => ({
      sessionId: selectedThread.sessionId,
      value:
        typeof update === "function"
          ? update(prev?.sessionId === selectedThread.sessionId ? prev.value : contactForm)
          : {
              ...(prev?.sessionId === selectedThread.sessionId ? prev.value : contactForm),
              ...update,
            },
    }));
  };

  const handleSaveContact = async () => {
    if (!selectedThread?.sessionId) return;
    setSavingContact(true);
    setContactError(null);
    try {
      const normalized: MetaInboxContactUpdate = {
        displayName: contactForm.displayName?.trim() || undefined,
        firstName: contactForm.firstName?.trim() || undefined,
        lastName: contactForm.lastName?.trim() || undefined,
        phone: contactForm.phone?.trim() || undefined,
        rut: contactForm.rut?.trim() || undefined,
        address: contactForm.address?.trim() || undefined,
        email: contactForm.email?.trim() || undefined,
        notes: contactForm.notes?.trim() || undefined,
        city: contactForm.city?.trim() || undefined,
        region: contactForm.region?.trim() || undefined,
        comuna: contactForm.comuna?.trim() || undefined,
      };
      await updateMetaInboxContact(selectedThread.sessionId, normalized);
      setContactDraft(null);
      mergeThread({
        sessionId: selectedThread.sessionId,
        actorExternalId: selectedThread.actorExternalId,
        objectType: selectedThread.objectType,
        displayName: normalized.displayName,
        firstName: normalized.firstName ?? null,
        lastName: normalized.lastName ?? null,
        phone: normalized.phone,
        rut: normalized.rut ?? null,
        address: normalized.address ?? null,
        email: normalized.email,
        notes: normalized.notes,
        city: normalized.city,
        region: normalized.region ?? null,
        comuna: normalized.comuna ?? null,
      });
    } catch (e: unknown) {
      setContactError(e instanceof Error ? e.message : "Error guardando contacto");
    } finally {
      setSavingContact(false);
    }
  };

  return { contactForm, setContactForm, savingContact, contactError, handleSaveContact };
}
