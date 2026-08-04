import { useEffect, useMemo, useRef } from "react";
import type { InfiniteData, QueryClient } from "@tanstack/react-query";
import {
  connectSocket,
  offMetaInboxMessageNew,
  offMetaInboxThreadUpsert,
  onMetaInboxMessageNew,
  onMetaInboxThreadUpsert,
} from "@/services/socket";
import { storage } from "@/lib/storage";
import type { MetaInboxContentJson, MetaInboxMessage, MetaInboxThread } from "@/types/metaInbox";
import { mergeThreadIntoList, sortThreads, threadMatchesStatus } from "../utils";
import type { InboxRealtimePayload } from "../types";
import type { StatusView } from "../constants";
import { metaInboxKeys } from "./metaInboxKeys";

const PAGE_SIZE = 50;
const DEBUG_PREFIX = "[DEBUG-metaInboxRealtime]";

interface UseThreadRealtimeParams {
  qc: QueryClient;
  qKey: readonly unknown[];
  statusView: StatusView;
  hasControlAgentes: boolean;
  currentUserId: number | null;
  selectedSessionId: string | null;
}

const isThreadsQueryKey = (queryKey: readonly unknown[]) =>
  queryKey.length >= 6 &&
  queryKey[0] === "metaInbox" &&
  queryKey[1] === "threads";

const updateThreadsQueryData = (
  old: InfiniteData<MetaInboxThread[]> | undefined,
  payload: InboxRealtimePayload,
  params: {
    statusView: StatusView;
    hasControlAgentes: boolean;
    currentUserId: number | null;
  },
) => {
  if (!old) return old;

  const allThreads = old.pages.flat();
  const merged = mergeThreadIntoList(allThreads, payload);
  const sorted = sortThreads(merged);

  const filtered = sorted.filter((thread) => {
    if (!threadMatchesStatus(thread, params.statusView)) return false;
    if (!params.hasControlAgentes) {
      if (thread.threadStatus === "CLOSED") return false;
      if (thread.assignedUserId !== null && thread.assignedUserId !== params.currentUserId) return false;
    }
    return true;
  });

  const pageCount = Math.max(old.pages.length, 1);
  const newPages: MetaInboxThread[][] = Array.from({ length: pageCount }, (_, i) =>
    filtered.slice(i * PAGE_SIZE, (i + 1) * PAGE_SIZE),
  ).filter((page, i) => i === 0 || page.length > 0);

  return { ...old, pages: newPages };
};

const debugRealtime = (event: string, payload: Record<string, unknown>) => {
  if (!storage.isMetaInboxRealtimeDebugEnabled()) return;
  console.debug(`${DEBUG_PREFIX} ${event}`, payload);
};

const summarizeMessageIds = (messages: MetaInboxMessage[]) =>
  messages.slice(-5).map((message) => ({
    externalEventId: message.externalEventId,
    occurredAt: message.occurredAt,
    direction: message.direction,
  }));

/**
 * Suscribe los eventos realtime de MetaInbox (thread upsert + mensaje nuevo) y
 * traduce cada payload a cambios de cache de React Query — adapter de
 * realtime tipado por dominio (ver ARCHITECTURE.md, Area 7).
 *
 * Expone `mergeThread` para que mutations (useThreadActions) apliquen el
 * mismo merge de cache que el realtime, sin duplicar la logica de filtrado.
 */
export function useThreadRealtime({
  qc,
  qKey,
  statusView,
  hasControlAgentes,
  currentUserId,
  selectedSessionId,
}: UseThreadRealtimeParams) {
  // Memoizado para no re-registrar los listeners de socket en cada render
  // (ver deps del useEffect mas abajo).
  const queueAlertQueryKey = useMemo(() => metaInboxKeys.queueAlerts(), []);

  // Ref para que el listener de socket siempre vea la version mas reciente de
  // qKey/statusView/permisos sin tener que volver a suscribirse en cada
  // cambio de filtro (el useEffect de abajo solo depende de selectedSessionId/qc).
  const mergeThreadRef = useRef<(payload: InboxRealtimePayload) => void>(null!);
  mergeThreadRef.current = (payload: InboxRealtimePayload) => {
    const cachedThreadQueries = qc.getQueriesData<InfiniteData<MetaInboxThread[]>>({
      queryKey: metaInboxKeys.threadsAll(),
    });

    for (const [queryKey] of cachedThreadQueries) {
      if (!isThreadsQueryKey(queryKey)) continue;
      const queryStatusView = String(queryKey[2] || "OPEN").toUpperCase() as StatusView;
      qc.setQueryData<InfiniteData<MetaInboxThread[]>>(queryKey, (old) =>
        updateThreadsQueryData(old, payload, {
          statusView: queryStatusView,
          hasControlAgentes,
          currentUserId,
        }),
      );
    }

    // Fallback defensivo: si por algun motivo aun no habia otras caches
    // materializadas, al menos garantizar el update sobre la vista activa.
    qc.setQueryData<InfiniteData<MetaInboxThread[]>>(qKey, (old) =>
      updateThreadsQueryData(old, payload, {
        statusView,
        hasControlAgentes,
        currentUserId,
      }),
    );
  };

  useEffect(() => {
    connectSocket();

    const handleThreadUpsert = (payload: Record<string, unknown>) => {
      debugRealtime("thread-upsert:received", payload);
      mergeThreadRef.current(payload as InboxRealtimePayload);
      qc.invalidateQueries({ queryKey: queueAlertQueryKey }).catch(() => undefined);
    };

    const handleMessageNew = (payload: Record<string, unknown>) => {
      const data = payload as InboxRealtimePayload;
      debugRealtime("message-new:received", {
        sessionId: data.sessionId ?? null,
        selectedSessionId,
        externalEventId: data.externalEventId ?? null,
        messageExternalId: data.messageExternalId ?? null,
        objectType: data.objectType ?? null,
        direction: data.direction ?? null,
        occurredAt: data.occurredAt ?? null,
        contentText: data.contentText ?? null,
      });
      mergeThreadRef.current(data);

      if (!data.sessionId || String(data.sessionId) !== selectedSessionId) {
        debugRealtime("message-new:skip-session-mismatch", {
          sessionId: data.sessionId ?? null,
          selectedSessionId,
          externalEventId: data.externalEventId ?? null,
          messageExternalId: data.messageExternalId ?? null,
        });
        return;
      }
      if (!data.externalEventId) {
        debugRealtime("message-new:skip-missing-externalEventId", {
          sessionId: data.sessionId ?? null,
          selectedSessionId,
          externalEventId: data.externalEventId ?? null,
          messageExternalId: data.messageExternalId ?? null,
          objectType: data.objectType ?? null,
          contentText: data.contentText ?? null,
        });
        return;
      }

      qc.setQueryData(
        metaInboxKeys.messages(selectedSessionId),
        (old: MetaInboxMessage[] = []) => {
          debugRealtime("message-new:cache-before", {
            sessionId: data.sessionId ?? null,
            selectedSessionId,
            externalEventId: data.externalEventId ?? null,
            messageExternalId: data.messageExternalId ?? null,
            count: old.length,
            tail: summarizeMessageIds(old),
          });
          if (old.some((m) => m.externalEventId === data.externalEventId)) {
            debugRealtime("message-new:skip-duplicate", {
              sessionId: data.sessionId ?? null,
              selectedSessionId,
              externalEventId: data.externalEventId ?? null,
              messageExternalId: data.messageExternalId ?? null,
            });
            return old;
          }
          const next: MetaInboxMessage = {
            externalEventId: String(data.externalEventId),
            messageExternalId: data.messageExternalId ? String(data.messageExternalId) : null,
            sessionId: String(data.sessionId),
            actorExternalId: data.actorExternalId ? String(data.actorExternalId) : "",
            objectType: data.objectType ? String(data.objectType) : "PAGE",
            eventKind: data.eventKind ? String(data.eventKind) : "message",
            direction: data.direction ? String(data.direction) : "INCOMING",
            contentText: data.contentText ? String(data.contentText) : null,
            contentJson: (data.contentJson as MetaInboxContentJson) || null,
            status: data.status ? String(data.status) : "received",
            occurredAt: data.occurredAt ? String(data.occurredAt) : new Date().toISOString(),
          };
          debugRealtime("message-new:append-chat-cache", {
            sessionId: next.sessionId,
            selectedSessionId,
            externalEventId: next.externalEventId,
            messageExternalId: next.messageExternalId,
            direction: next.direction,
            occurredAt: next.occurredAt,
            previousCount: old.length,
            nextCount: old.length + 1,
            tailBefore: summarizeMessageIds(old),
            tailAfter: summarizeMessageIds([...old, next]),
          });
          return [...old, next];
        },
      );
    };

    onMetaInboxThreadUpsert(handleThreadUpsert);
    onMetaInboxMessageNew(handleMessageNew);

    return () => {
      offMetaInboxThreadUpsert(handleThreadUpsert);
      offMetaInboxMessageNew(handleMessageNew);
    };
  }, [selectedSessionId, qc, queueAlertQueryKey]);

  return {
    mergeThread: (payload: InboxRealtimePayload) => mergeThreadRef.current(payload),
  };
}
