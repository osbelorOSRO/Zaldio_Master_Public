import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  assignMetaInboxThread,
  claimMetaInboxThread,
  ensureWhatsappThread,
  releaseMetaInboxThread,
  reopenMetaInboxThread,
  updateMetaInboxThreadControl,
  updateWhatsappBlockStatus,
} from "@/services/metaInbox.service";
import type {
  MetaInboxMessage,
  MetaInboxThread,
  MetaInboxThreadControlUpdate,
} from "@/types/metaInbox";
import type { InboxRealtimePayload } from "../types";
import { metaInboxKeys } from "./metaInboxKeys";
import type { SelectionState } from "./selectionReducer";
import { storage } from "@/lib/storage";

const DEBUG_PREFIX = "[DEBUG-metaInboxLifecycle]";

const debugLifecycle = (event: string, payload: Record<string, unknown>) => {
  if (!storage.isMetaInboxRealtimeDebugEnabled()) return;
  console.debug(`${DEBUG_PREFIX} ${event}`, payload);
};

type BlockResult = {
  gatewayResult?: { jidUsed?: string };
  identity?: { preferredBlockJid?: string };
};

interface UseThreadLifecycleActionsParams {
  selectedThread: MetaInboxThread | null;
  mergeThread: (payload: InboxRealtimePayload) => void;
  setError: (message: string | null) => void;
  onSelectionPatch: (patch: Partial<SelectionState>) => void;
  onSelectThread: (thread: MetaInboxThread | null, showDetail?: boolean) => void;
}

/**
 * Ciclo de vida del thread seleccionado: control (stage/attention/etc),
 * abrir nueva atencion, tomar/liberar/reasignar, bloqueo de WhatsApp.
 */
export function useThreadLifecycleActions({
  selectedThread,
  mergeThread,
  setError,
  onSelectionPatch,
  onSelectThread,
}: UseThreadLifecycleActionsParams) {
  const qc = useQueryClient();
  const [whatsappBlockFeedback, setWhatsappBlockFeedback] = useState<string | null>(null);

  const { mutateAsync: threadControlMut, isPending: savingThreadControl } = useMutation({
    mutationFn: ({
      sessionId,
      patch,
    }: {
      sessionId: string;
      patch: MetaInboxThreadControlUpdate;
    }) => updateMetaInboxThreadControl(sessionId, patch),
    onSuccess: (_, { sessionId, patch }) => {
      mergeThread({
        sessionId,
        actorExternalId: selectedThread?.actorExternalId,
        objectType: selectedThread?.objectType,
        ...patch,
      });
      if (selectedThread?.sessionId === sessionId) {
        onSelectionPatch({
          selectedThreadSnapshot: {
            ...selectedThread,
            ...patch,
          } as MetaInboxThread,
        });
      }
      qc.invalidateQueries({ queryKey: metaInboxKeys.queueAlerts() }).catch(() => undefined);
    },
    onError: (e: unknown) =>
      setError(e instanceof Error ? e.message : "Error actualizando thread"),
  });

  const { mutateAsync: reopenMut, isPending: reopeningThread } = useMutation({
    mutationFn: (sessionId: string) => reopenMetaInboxThread(sessionId),
    onSuccess: (reopened) => {
      mergeThread(reopened);
      onSelectThread(reopened, true);
      qc.setQueryData(metaInboxKeys.messages(reopened.sessionId), [] as MetaInboxMessage[]);
      qc.invalidateQueries({ queryKey: metaInboxKeys.queueAlerts() }).catch(() => undefined);
    },
    onError: (e: unknown) =>
      setError(e instanceof Error ? e.message : "Error abriendo nueva atencion"),
  });

  const { mutateAsync: claimMut, isPending: claimingThread } = useMutation({
    mutationFn: (sessionId: string) => claimMetaInboxThread(sessionId),
    onSuccess: (claimed) => {
      const messagesBefore = qc.getQueryData<MetaInboxMessage[]>(
        metaInboxKeys.messages(claimed.sessionId),
      ) ?? [];
      debugLifecycle("claim:onSuccess:before-select", {
        claimedSessionId: claimed.sessionId,
        selectedThreadSessionId: selectedThread?.sessionId ?? null,
        messagesCountBefore: messagesBefore.length,
        lastMessageExternalEventId:
          messagesBefore.length > 0 ? messagesBefore[messagesBefore.length - 1]?.externalEventId : null,
        claimedAssignedUserId: claimed.assignedUserId ?? null,
        claimedAttentionMode: claimed.attentionMode ?? null,
        claimedThreadStatus: claimed.threadStatus ?? null,
      });
      mergeThread(claimed);
      onSelectThread(claimed);
      const messagesAfter = qc.getQueryData<MetaInboxMessage[]>(
        metaInboxKeys.messages(claimed.sessionId),
      ) ?? [];
      debugLifecycle("claim:onSuccess:after-select", {
        claimedSessionId: claimed.sessionId,
        selectedThreadSessionId: selectedThread?.sessionId ?? null,
        messagesCountAfter: messagesAfter.length,
        lastMessageExternalEventId:
          messagesAfter.length > 0 ? messagesAfter[messagesAfter.length - 1]?.externalEventId : null,
      });
      qc.invalidateQueries({ queryKey: metaInboxKeys.queueAlerts() }).catch(() => undefined);
    },
    onError: (e: unknown) =>
      setError(e instanceof Error ? e.message : "Error tomando el chat"),
  });

  const { mutateAsync: releaseMut, isPending: releasingThread } = useMutation({
    mutationFn: (sessionId: string) => releaseMetaInboxThread(sessionId),
    onSuccess: (released) => {
      mergeThread(released);
      onSelectThread(released);
      qc.invalidateQueries({ queryKey: metaInboxKeys.queueAlerts() }).catch(() => undefined);
    },
    onError: (e: unknown) =>
      setError(e instanceof Error ? e.message : "Error liberando el chat"),
  });

  const { mutateAsync: assignMut, isPending: assigningThread } = useMutation({
    mutationFn: ({ sessionId, userId }: { sessionId: string; userId: number }) =>
      assignMetaInboxThread(sessionId, userId),
    onSuccess: (assigned) => {
      mergeThread(assigned);
      onSelectThread(assigned);
      qc.invalidateQueries({ queryKey: metaInboxKeys.queueAlerts() }).catch(() => undefined);
    },
    onError: (e: unknown) =>
      setError(e instanceof Error ? e.message : "Error reasignando el chat"),
  });

  const {
    mutateAsync: blockMut,
    isPending: blockPending,
    variables: blockVars,
  } = useMutation({
    mutationFn: ({ action }: { action: "block" | "unblock" }) =>
      updateWhatsappBlockStatus({
        action,
        sessionId: selectedThread?.sessionId,
        actorExternalId: selectedThread?.actorExternalId,
        phone: selectedThread?.phone,
      }) as Promise<BlockResult>,
    onSuccess: (result, { action }) => {
      const jidUsed =
        result?.gatewayResult?.jidUsed ||
        result?.identity?.preferredBlockJid ||
        "";
      setWhatsappBlockFeedback(
        action === "block"
          ? `Contacto bloqueado${jidUsed ? ` (${jidUsed})` : ""}.`
          : `Contacto desbloqueado${jidUsed ? ` (${jidUsed})` : ""}.`,
      );
      mergeThread({
        sessionId: selectedThread?.sessionId,
        actorExternalId: selectedThread?.actorExternalId,
        objectType: selectedThread?.objectType,
        whatsappBlockStatus: action === "block" ? "blocked" : "unblocked",
        whatsappBlockUpdatedAt: new Date().toISOString(),
        whatsappBlockJidUsed: jidUsed || null,
      });
      qc.invalidateQueries({ queryKey: metaInboxKeys.threadsAll() });
    },
    onError: (e: unknown) =>
      setError(
        e instanceof Error ? e.message : "Error actualizando bloqueo de WhatsApp",
      ),
  });

  const handleThreadControlChange = (patch: MetaInboxThreadControlUpdate) => {
    if (!selectedThread?.sessionId) return;
    setError(null);
    return threadControlMut({ sessionId: selectedThread.sessionId, patch }).catch(() => undefined);
  };

  const handleReopenThread = (sessionId: string) => {
    setError(null);
    return reopenMut(sessionId).catch(() => undefined);
  };

  const handleClaimThread = (sessionId: string) => {
    setError(null);
    return claimMut(sessionId).catch(() => undefined);
  };

  const handleReleaseThread = (sessionId: string) => {
    setError(null);
    return releaseMut(sessionId).catch(() => undefined);
  };

  const handleCreateNewAttention = async (): Promise<void> => {
    if (!selectedThread?.actorExternalId) return;
    setError(null);
    try {
      const created = await ensureWhatsappThread(selectedThread.actorExternalId);
      mergeThread(created);
      onSelectThread(created, true);
      qc.setQueryData(metaInboxKeys.messages(created.sessionId), [] as MetaInboxMessage[]);
      qc.invalidateQueries({ queryKey: metaInboxKeys.queueAlerts() }).catch(() => undefined);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "No se pudo crear una nueva atención");
    }
  };

  const handleAssignThread = (sessionId: string, userId: number) => {
    setError(null);
    return assignMut({ sessionId, userId }).catch(() => undefined);
  };

  const handleWhatsappBlockStatus = (action: "block" | "unblock") => {
    setError(null);
    setWhatsappBlockFeedback(null);
    return blockMut({ action }).catch(() => undefined);
  };

  return {
    savingThreadControl,
    reopeningThread,
    claimingThread,
    releasingThread,
    assigningThread,
    updatingWhatsappBlock: blockPending ? (blockVars?.action ?? null) : null,
    whatsappBlockFeedback,
    handleThreadControlChange,
    handleReopenThread,
    handleClaimThread,
    handleReleaseThread,
    handleCreateNewAttention,
    handleAssignThread,
    handleWhatsappBlockStatus,
  };
}
