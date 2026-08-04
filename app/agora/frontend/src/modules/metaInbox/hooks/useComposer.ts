import { useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { fetchShortcuts } from "@/services/shortcut.service";
import type { Shortcut } from "@/types/shortcut";

type ComposerDraft = { text: string; media: File | null };
type BooleanSetter = (value: SetStateAction<boolean>) => void;

const EMPTY_DRAFT: ComposerDraft = { text: "", media: null };
const NO_SESSION_KEY = "__none__";

function createSessionPanelSetter(
  setOpenSessionKey: Dispatch<SetStateAction<string | null>>,
  sessionKey: string,
): BooleanSetter {
  return (value) => {
    setOpenSessionKey((prevSessionKey) => {
      const wasOpenForCurrentSession = prevSessionKey === sessionKey;
      const nextValue =
        typeof value === "function" ? value(wasOpenForCurrentSession) : value;
      return nextValue ? sessionKey : null;
    });
  };
}

/**
 * Borrador del composer (texto + adjunto pendiente) por thread — cambiar de
 * chat no debe perder ni mezclar lo que el usuario escribió sin enviar en
 * otro. Cada `sessionId` tiene su propio draft en memoria; los paneles UI
 * (grabadora, respuestas rápidas, stickers) sí se cierran al cambiar de chat.
 */
export function useComposer(sessionId: string | null) {
  const [draftsBySession, setDraftsBySession] = useState<Record<string, ComposerDraft>>({});
  const [recorderSessionKey, setRecorderSessionKey] = useState<string | null>(null);
  const [respuestasPanelSessionKey, setRespuestasPanelSessionKey] = useState<string | null>(null);
  const [stickerPanelSessionKey, setStickerPanelSessionKey] = useState<string | null>(null);
  const [respuestasList, setRespuestasList] = useState<Shortcut[]>([]);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const sessionKey = sessionId ?? NO_SESSION_KEY;
  const current = draftsBySession[sessionKey] ?? EMPTY_DRAFT;
  const draft = current.text;
  const pendingMedia = current.media;
  const showRecorder = recorderSessionKey === sessionKey;
  const showRespuestasPanel = respuestasPanelSessionKey === sessionKey;
  const showStickerPanel = stickerPanelSessionKey === sessionKey;
  const slashSuggestions = useMemo(() => {
    if (!draft.startsWith("/") || draft.includes(" ")) return [];
    const query = draft.toLowerCase();
    return respuestasList.filter((r) => r.atajo.toLowerCase().startsWith(query));
  }, [draft, respuestasList]);
  const setShowRecorder = createSessionPanelSetter(setRecorderSessionKey, sessionKey);
  const setShowRespuestasPanel = createSessionPanelSetter(
    setRespuestasPanelSessionKey,
    sessionKey,
  );
  const setShowStickerPanel = createSessionPanelSetter(setStickerPanelSessionKey, sessionKey);

  useEffect(() => {
    fetchShortcuts().then(setRespuestasList).catch(() => {});
  }, []);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    const next = Math.min(el.scrollHeight, 128);
    el.style.height = `${next}px`;
    el.style.overflowY = el.scrollHeight > 128 ? "auto" : "hidden";
  }, [draft]);

  const updateCurrent = (patch: Partial<ComposerDraft>) => {
    setDraftsBySession((prev) => ({
      ...prev,
      [sessionKey]: { ...(prev[sessionKey] ?? EMPTY_DRAFT), ...patch },
    }));
  };

  const handleDraftChange = (value: string) => {
    updateCurrent({ text: value });
  };

  const applyRespuesta = (texto: string) => {
    updateCurrent({ text: texto });
    setTimeout(() => textareaRef.current?.focus(), 0);
  };

  const clearDraft = () => {
    updateCurrent({ text: "" });
  };

  const setPendingMedia = (file: File | null) => updateCurrent({ media: file });

  return {
    draft,
    pendingMedia,
    setPendingMedia,
    showRecorder,
    setShowRecorder,
    showRespuestasPanel,
    setShowRespuestasPanel,
    showStickerPanel,
    setShowStickerPanel,
    slashSuggestions,
    textareaRef,
    handleDraftChange,
    applyRespuesta,
    clearDraft,
  };
}
