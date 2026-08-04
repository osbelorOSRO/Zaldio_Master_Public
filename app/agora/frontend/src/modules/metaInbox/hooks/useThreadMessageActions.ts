import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef } from "react";
import { sendMetaInboxMedia, sendMetaInboxText } from "@/services/metaInbox.service";
import type { MetaInboxMessage, MetaInboxThread } from "@/types/metaInbox";
import { normalizeMediaUrl } from "@/utils/mediaUrl";
import type { InboxRealtimePayload } from "../types";
import { metaInboxKeys } from "./metaInboxKeys";

type SendResult = {
  externalEventId?: string;
  messageExternalId?: string | null;
  occurredAt?: string;
  mediaType?: string;
  mediaUrl?: string;
};

interface UseThreadMessageActionsParams {
  selectedThread: MetaInboxThread | null;
  mergeThread: (payload: InboxRealtimePayload) => void;
  setError: (message: string | null) => void;
}

function createIdempotencyKey(prefix: string): string {
  const randomPart =
    globalThis.crypto?.randomUUID?.() || `${Date.now()}_${Math.random().toString(16).slice(2, 10)}`;
  return `${prefix}_${randomPart}`;
}

/** Enviar texto, media o sticker al thread seleccionado. */
export function useThreadMessageActions({
  selectedThread,
  mergeThread,
  setError,
}: UseThreadMessageActionsParams) {
  const qc = useQueryClient();
  const sendTextInFlightRef = useRef(false);
  const sendMediaInFlightRef = useRef(false);

  const selectedWhatsappBlocked =
    String(selectedThread?.objectType || "").toUpperCase() === "WHATSAPP" &&
    String(selectedThread?.whatsappBlockStatus || "").toLowerCase() === "blocked";

  const appendOutgoingText = (sessionId: string, text: string, result: SendResult) => {
    const externalEventId =
      result?.externalEventId ||
      `out_local_${Date.now()}_${Math.random().toString(16).slice(2, 8)}`;
    qc.setQueryData(metaInboxKeys.messages(sessionId), (old: MetaInboxMessage[] = []) => {
      if (old.some((m) => m.externalEventId === externalEventId)) return old;
      return [
        ...old,
        {
          externalEventId,
          messageExternalId: result?.messageExternalId || null,
          sessionId,
          actorExternalId: selectedThread?.actorExternalId ?? "",
          objectType: selectedThread?.objectType ?? "PAGE",
          eventKind: "message",
          direction: "OUTGOING",
          contentText: text,
          contentJson: null,
          status: "sent",
          occurredAt: result?.occurredAt || new Date().toISOString(),
        } as MetaInboxMessage,
      ];
    });
    mergeThread({
      sessionId,
      actorExternalId: selectedThread?.actorExternalId,
      objectType: selectedThread?.objectType,
      lastMessageText: text,
      lastDirection: "OUTGOING",
      lastMessageAt: result?.occurredAt || new Date().toISOString(),
    });
  };

  const { mutateAsync: sendTextMut, isPending: sending } = useMutation({
    mutationFn: ({
      sessionId,
      text,
      idempotencyKey,
    }: {
      sessionId: string;
      text: string;
      idempotencyKey: string;
    }) => sendMetaInboxText(sessionId, text, idempotencyKey) as Promise<SendResult>,
    onSuccess: (result, { sessionId, text }) => appendOutgoingText(sessionId, text, result),
    onError: (e: unknown) => setError(e instanceof Error ? e.message : "Error enviando mensaje"),
  });

  const { mutateAsync: sendMediaMut, isPending: sendingMedia } = useMutation({
    mutationFn: ({
      sessionId,
      file,
      caption,
      idempotencyKey,
    }: {
      sessionId: string;
      file: File;
      caption?: string;
      idempotencyKey: string;
    }) => sendMetaInboxMedia(sessionId, file, caption, idempotencyKey) as Promise<SendResult>,
    onSuccess: (result, { sessionId, caption }) => {
      const mediaType =
        String(result?.mediaType || "").toLowerCase() === "audio" ? "audio" : "image";
      const mediaUrl = normalizeMediaUrl(result?.mediaUrl ? String(result.mediaUrl) : "");
      const text = caption?.trim() || (mediaType === "audio" ? "[audio]" : "[imagen]");
      const externalEventId =
        result?.externalEventId ||
        `out_local_${Date.now()}_${Math.random().toString(16).slice(2, 8)}`;
      qc.setQueryData(metaInboxKeys.messages(sessionId), (old: MetaInboxMessage[] = []) => {
        if (old.some((m) => m.externalEventId === externalEventId)) return old;
        return [
          ...old,
          {
            externalEventId,
            messageExternalId: result?.messageExternalId || null,
            sessionId,
            actorExternalId: selectedThread?.actorExternalId ?? "",
            objectType: selectedThread?.objectType ?? "PAGE",
            eventKind: "message",
            direction: "OUTGOING",
            contentText: text,
            contentJson: { mediaType, mediaUrl, caption: caption?.trim() || null },
            status: "sent",
            occurredAt: result?.occurredAt || new Date().toISOString(),
          } as MetaInboxMessage,
        ];
      });
      mergeThread({
        sessionId,
        actorExternalId: selectedThread?.actorExternalId,
        objectType: selectedThread?.objectType,
        lastMessageText: text,
        lastDirection: "OUTGOING",
        lastMessageAt: result?.occurredAt || new Date().toISOString(),
      });
    },
    onError: (e: unknown) => setError(e instanceof Error ? e.message : "Error enviando archivo"),
  });

  const handleSend = async (text: string) => {
    if (!selectedThread?.sessionId || !text.trim() || sendTextInFlightRef.current) return;
    if (selectedWhatsappBlocked) {
      setError("Este contacto está bloqueado.");
      return;
    }
    sendTextInFlightRef.current = true;
    setError(null);
    try {
      await sendTextMut({
        sessionId: selectedThread.sessionId,
        text: text.trim(),
        idempotencyKey: createIdempotencyKey("thread_text"),
      });
    } catch {
      // onError ya deja el mensaje visible; solo evitamos rechazos no manejados.
    } finally {
      sendTextInFlightRef.current = false;
    }
  };

  const handleSendMedia = async (file: File, caption?: string): Promise<boolean> => {
    if (!selectedThread?.sessionId || sendMediaInFlightRef.current) return false;
    if (selectedWhatsappBlocked) {
      setError("Este contacto está bloqueado.");
      return false;
    }
    sendMediaInFlightRef.current = true;
    setError(null);
    try {
      await sendMediaMut({
        sessionId: selectedThread.sessionId,
        file,
        caption,
        idempotencyKey: createIdempotencyKey("thread_media"),
      });
      return true;
    } catch {
      return false;
    } finally {
      sendMediaInFlightRef.current = false;
    }
  };

  const handleSendSticker = async (url: string): Promise<void> => {
    if (!selectedThread?.sessionId) return;
    if (selectedWhatsappBlocked) {
      setError("Este contacto está bloqueado.");
      return;
    }
    setError(null);
    try {
      const { sendSticker } = await import("@/services/sticker.service");
      const result = await sendSticker(
        selectedThread.sessionId,
        url,
        createIdempotencyKey("thread_sticker")
      );
      const externalEventId =
        result?.externalEventId ||
        `out_sticker_${Date.now()}_${Math.random().toString(16).slice(2, 8)}`;
      const occurredAt = result?.occurredAt || new Date().toISOString();
      qc.setQueryData(
        metaInboxKeys.messages(selectedThread.sessionId),
        (old: MetaInboxMessage[] = []) => {
          if (old.some((m) => m.externalEventId === externalEventId)) return old;
          return [
            ...old,
            {
              externalEventId,
              messageExternalId: null,
              sessionId: selectedThread.sessionId,
              actorExternalId: selectedThread.actorExternalId,
              objectType: selectedThread.objectType,
              eventKind: "message",
              direction: "OUTGOING" as const,
              contentText: "[sticker]",
              contentJson: { mediaType: "sticker", mediaUrl: url },
              status: "sent",
              occurredAt,
            } as MetaInboxMessage,
          ];
        }
      );
    } catch {
      setError("No se pudo enviar el sticker.");
    }
  };

  return {
    selectedWhatsappBlocked,
    sending: sending || sendingMedia,
    handleSend,
    handleSendMedia,
    handleSendSticker,
  };
}
