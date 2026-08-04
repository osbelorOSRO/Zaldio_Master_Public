import { FormEvent, useReducer, useState } from "react";
import {
  updateMetaInboxContact,
  updateWhatsappBlockStatus,
} from "@/services/metaInbox.service";
import type {
  MetaInboxContactUpdate,
  MetaInboxDirectoryContact,
} from "@/types/metaInbox";
import { emptyEditForm, type EditContactForm } from "../constants";

// ── Estado del modal "Editar contacto" ───────────────────────────────────────
// contact/form/saving/error cambian siempre juntos como una sola transición
// (abrir → poblar formulario → guardar → cerrar), por eso viven en un solo
// useReducer en vez de 4 useState independientes.

interface EditModalState {
  contact: MetaInboxDirectoryContact | null;
  form: EditContactForm;
  saving: boolean;
  error: string | null;
}

type EditModalAction =
  | { type: "opened"; contact: MetaInboxDirectoryContact; form: EditContactForm }
  | { type: "closed" }
  | { type: "fieldChanged"; patch: Partial<EditContactForm> }
  | { type: "saveStarted" }
  | { type: "saveSucceeded" }
  | { type: "saveFailed"; error: string };

const initialState: EditModalState = {
  contact: null,
  form: emptyEditForm,
  saving: false,
  error: null,
};

function editModalReducer(state: EditModalState, action: EditModalAction): EditModalState {
  switch (action.type) {
    case "opened":
      return { contact: action.contact, form: action.form, saving: false, error: null };
    case "closed":
      return { ...state, contact: null };
    case "fieldChanged":
      return { ...state, form: { ...state.form, ...action.patch } };
    case "saveStarted":
      return { ...state, saving: true, error: null };
    case "saveSucceeded":
      return { ...state, saving: false, contact: null };
    case "saveFailed":
      return { ...state, saving: false, error: action.error };
    default:
      return state;
  }
}

interface Options {
  onSaved: () => void;
}

/**
 * Estado y acciones del modal de edición de contacto, incluyendo el
 * bloqueo/desbloqueo de WhatsApp.
 *
 * `blockingWa` y `blockFeedback` quedan fuera del reducer a propósito:
 * describen una acción independiente (bloquear/desbloquear) que no forma
 * parte de la transición de abrir/editar/guardar el formulario — se puede
 * bloquear un contacto sin tocar ni guardar el formulario.
 */
export function useEditContactModal({ onSaved }: Options) {
  const [state, dispatch] = useReducer(editModalReducer, initialState);
  const [blockingWa, setBlockingWa]       = useState<"block" | "unblock" | null>(null);
  const [blockFeedback, setBlockFeedback] = useState<string | null>(null);

  const open = (contact: MetaInboxDirectoryContact) => {
    setBlockFeedback(null);
    dispatch({
      type: "opened",
      contact,
      form: {
        displayName: contact.displayName ?? "",
        firstName:   contact.firstName  ?? "",
        lastName:    contact.lastName   ?? "",
        phone:       contact.phone      ?? "",
        email:       contact.email      ?? "",
        rut:         contact.rut        ?? "",
        address:     contact.address    ?? "",
        city:        contact.city       ?? "",
        region:      contact.region     ?? "",
        notes:       contact.notes      ?? "",
      },
    });
  };

  const close = () => dispatch({ type: "closed" });

  const updateField = (patch: Partial<EditContactForm>) => dispatch({ type: "fieldChanged", patch });

  const handleBlock = async (action: "block" | "unblock") => {
    if (!state.contact) return;
    setBlockingWa(action);
    setBlockFeedback(null);
    try {
      const result = await updateWhatsappBlockStatus({
        action,
        actorExternalId: state.contact.actorExternalId,
        phone: state.contact.phone ?? undefined,
      });
      const jidUsed = (result as { gatewayResult?: { jidUsed?: string }; identity?: { preferredBlockJid?: string } })?.gatewayResult?.jidUsed || (result as { gatewayResult?: { jidUsed?: string }; identity?: { preferredBlockJid?: string } })?.identity?.preferredBlockJid || "";
      setBlockFeedback(
        action === "block"
          ? `Bloqueado${jidUsed ? ` (${jidUsed})` : ""}`
          : `Desbloqueado${jidUsed ? ` (${jidUsed})` : ""}`,
      );
    } catch (e: unknown) {
      setBlockFeedback(e instanceof Error ? e.message : "Error al actualizar bloqueo");
    } finally {
      setBlockingWa(null);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!state.contact?.lastThreadSessionId) return;
    dispatch({ type: "saveStarted" });
    try {
      const patch: MetaInboxContactUpdate = {
        displayName: state.form.displayName?.trim() || undefined,
        firstName:   state.form.firstName?.trim()   || undefined,
        lastName:    state.form.lastName?.trim()     || undefined,
        phone:       state.form.phone?.trim()        || undefined,
        email:       state.form.email?.trim()        || undefined,
        rut:         state.form.rut?.trim()          || undefined,
        address:     state.form.address?.trim()      || undefined,
        city:        state.form.city?.trim()         || undefined,
        region:      state.form.region?.trim()       || undefined,
        notes:       state.form.notes?.trim()        || undefined,
      };
      await updateMetaInboxContact(state.contact.lastThreadSessionId, patch);
      dispatch({ type: "saveSucceeded" });
      onSaved();
    } catch (e: unknown) {
      dispatch({
        type: "saveFailed",
        error: e instanceof Error ? e.message : "No se pudo guardar el contacto.",
      });
    }
  };

  return {
    contact: state.contact,
    form: state.form,
    saving: state.saving,
    error: state.error,
    blockingWa,
    blockFeedback,
    open,
    close,
    updateField,
    handleBlock,
    handleSubmit,
  };
}
