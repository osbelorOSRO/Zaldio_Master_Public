import { useEffect, useMemo, useReducer, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { listMetaInboxMessages, listMetaInboxThreads } from "@/services/metaInbox.service";
import type { MetaInboxAssignmentView, MetaInboxThread } from "@/types/metaInbox";
import { useSession } from "@/context/SessionContext";
import { useMetaInboxUnread } from "../context/MetaInboxUnreadContext";
import { type StatusView } from "../constants";
import {
  compactActorId,
  getQueueAlertLevel,
  isHumanQueueThread,
  normalizeText,
  sortThreads,
  summarizeQueueAlerts,
  threadMatchesStatus,
} from "../utils";
import { metaInboxKeys } from "./metaInboxKeys";
import { useMetaInboxPermissions } from "./useMetaInboxPermissions";
import { useThreadRealtime } from "./useThreadRealtime";
import { useThreadActions } from "./useThreadActions";
import { INITIAL_SELECTION, selectionReducer, type SelectionState } from "./selectionReducer";
import { storage } from "@/lib/storage";

const PAGE_SIZE = 50;
const DEBUG_PREFIX = "[DEBUG-metaInboxMessagesQuery]";

const debugMessagesQuery = (event: string, payload: Record<string, unknown>) => {
  if (!storage.isMetaInboxRealtimeDebugEnabled()) return;
  console.debug(`${DEBUG_PREFIX} ${event}`, payload);
};

const matchesThreadFilters = (
  thread: MetaInboxThread,
  params: {
    statusView: StatusView;
    hasControlAgentes: boolean;
    currentUserId: number | null;
    providerFilter: string;
    attentionFilter: string;
    query: string;
  },
) => {
  const visibleForStatus = threadMatchesStatus(thread, params.statusView);
  const visibleForAgent =
    params.hasControlAgentes ||
    (thread.threadStatus !== "CLOSED" &&
      (thread.assignedUserId === null || thread.assignedUserId === params.currentUserId));
  const visibleForProvider =
    params.providerFilter === "ALL" ||
    String(thread.objectType || "").toUpperCase() === params.providerFilter;
  const visibleForAttention =
    params.attentionFilter === "ALL" ||
    String(thread.attentionMode || "").toUpperCase() === params.attentionFilter;
  const haystack = [
    thread.displayName,
    thread.phone,
    thread.actorExternalId,
    thread.sessionId,
    thread.objectType,
    thread.sourceChannel,
    thread.threadStage,
    thread.threadStatus,
    thread.attentionMode,
    thread.lastMessageText,
  ]
    .map(normalizeText)
    .join(" ");

  return (
    visibleForStatus &&
    visibleForAgent &&
    visibleForProvider &&
    visibleForAttention &&
    (!params.query || haystack.includes(params.query))
  );
};

export function useMetaInbox() {
  const qc = useQueryClient();
  const { user: tokenData } = useSession();
  const { getUnreadCount, setActiveThread } = useMetaInboxUnread();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedSessionId = searchParams.get("sessionId");
  const requestedActorId = searchParams.get("actor");

  const [error, setError] = useState<string | null>(null);
  const [openMenuForSessionId, setOpenMenuForSessionId] = useState<string | null>(null);
  const [selection, dispatchSelection] = useReducer(selectionReducer, INITIAL_SELECTION);
  const [searchQuery, setSearchQuery] = useState("");
  const [providerFilter, setProviderFilter] = useState("ALL");
  const [attentionFilter, setAttentionFilter] = useState("ALL");
  const [assignmentView, setAssignmentView] = useState<MetaInboxAssignmentView>("ALL");
  const [mobileShowChat, setMobileShowChat] = useState(false);
  const {
    selectedSessionId,
    detailSessionId,
    statusView,
    selectedThreadSnapshot,
  } = selection;
  const setDetailSessionId = (nextDetailSessionId: string | null) => {
    dispatchSelection({ type: "patch", patch: { detailSessionId: nextDetailSessionId } });
  };

  const { canManageAssignments, currentUserId, hasControlAgentes } = useMetaInboxPermissions(tokenData);

  // ── Queries ──────────────────────────────────────────────────────────────────

  const qKey = useMemo(
    () => metaInboxKeys.threads(statusView, providerFilter, attentionFilter, assignmentView),
    [statusView, providerFilter, attentionFilter, assignmentView],
  );

  const {
    data: threadsData,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isLoading: loadingThreads,
  } = useInfiniteQuery({
    queryKey: qKey,
    queryFn: ({ pageParam = 0 }) =>
      listMetaInboxThreads({
        limit: PAGE_SIZE,
        offset: pageParam as number,
        statusView,
        objectType: providerFilter === "ALL" ? undefined : providerFilter,
        attentionMode: attentionFilter === "ALL" ? undefined : attentionFilter,
        assignmentView,
      }),
    initialPageParam: 0,
    getNextPageParam: (lastPage, allPages) => {
      if (lastPage.length < PAGE_SIZE) return undefined;
      return allPages.reduce((sum, page) => sum + page.length, 0);
    },
    staleTime: 60_000,
  });

  const threads = useMemo(() => {
    return sortThreads((threadsData?.pages ?? []).flat());
  }, [threadsData]);

  const selectedThread = useMemo(() => {
    const current = threads.find((t) => t.sessionId === selectedSessionId) || null;
    if (current) return current;
    if (selectedThreadSnapshot && selectedThreadSnapshot.sessionId === selectedSessionId) {
      return selectedThreadSnapshot;
    }
    return null;
  }, [selectedSessionId, selectedThreadSnapshot, threads]);

  const { data: messages = [], isLoading: loadingMessages } = useQuery({
    queryKey: metaInboxKeys.messages(selectedSessionId),
    queryFn: () => listMetaInboxMessages(selectedSessionId!, false),
    enabled: !!selectedSessionId,
    staleTime: 30_000,
  });

  useEffect(() => {
    if (!selectedSessionId) return;
    debugMessagesQuery("messages-query:update", {
      selectedSessionId,
      loadingMessages,
      count: messages.length,
      tail: messages.slice(-5).map((message) => ({
        externalEventId: message.externalEventId,
        occurredAt: message.occurredAt,
        direction: message.direction,
      })),
    });
  }, [selectedSessionId, loadingMessages, messages]);

  const { data: queueThreads = [] } = useQuery({
    queryKey: metaInboxKeys.queueAlerts(),
    queryFn: () =>
      listMetaInboxThreads({
        limit: 200,
        offset: 0,
        statusView: "OPEN",
        attentionMode: "HUMAN",
        assignmentView: "UNASSIGNED",
    }),
    staleTime: 30_000,
  });

  // Tick periodico: sin esto las edades de cola solo se recalculan cuando
  // otro estado fuerza re-render, y los componentes que reciben nowTick
  // quedarian congelados en el instante del primer render.
  const [nowTick, setNowTick] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNowTick(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);
  const now = nowTick;

  // ── Realtime ─────────────────────────────────────────────────────────────────

  const { mergeThread } = useThreadRealtime({
    qc,
    qKey,
    statusView,
    hasControlAgentes,
    currentUserId,
    selectedSessionId,
  });

  // ── Derived state ────────────────────────────────────────────────────────────

  const showContactPanel = !!selectedThread && detailSessionId === selectedSessionId;

  const normalizedSearchQuery = useMemo(() => normalizeText(searchQuery.trim()), [searchQuery]);

  const filteredThreads = useMemo(
    () =>
      threads.filter((thread) =>
      matchesThreadFilters(thread, {
        statusView,
        hasControlAgentes,
        currentUserId,
        providerFilter,
        attentionFilter,
        query: normalizedSearchQuery,
      }),
    ),
    [attentionFilter, currentUserId, hasControlAgentes, normalizedSearchQuery, providerFilter, statusView, threads],
  );

  const setStatusView = (nextStatusView: StatusView) => {
    dispatchSelection({ type: "patch", patch: { statusView: nextStatusView } });
  };

  const queueAlertSummary = useMemo(
    () => summarizeQueueAlerts(queueThreads, now),
    [queueThreads, now],
  );

  const selectedThreadQueueAlertLevel = useMemo(
    () => (selectedThread ? getQueueAlertLevel(selectedThread, now) : null),
    [selectedThread, now],
  );

  const selectedThreadIsHumanQueue = useMemo(
    () => (selectedThread ? isHumanQueueThread(selectedThread) : false),
    [selectedThread],
  );

  // ── Auto-selección ───────────────────────────────────────────────────────────
  // Solo se abre un chat automaticamente cuando viene de un deep link
  // explicito (?sessionId=/?actor= en la URL, ej. "Ver en inbox" desde
  // Leads/Pipeline) — nunca por defecto al entrar a la pagina sin seleccion.
  // Los otros dos casos validos (doble click en la tarjeta, boton de panel
  // lateral) van por `selectThread`, no por este efecto.

  useEffect(() => {
    if (loadingThreads || threads.length === 0) return;
    if (!requestedSessionId && !requestedActorId) return;

    const findRequestedThread = (items: MetaInboxThread[]) => {
      if (requestedSessionId) return items.find((t) => t.sessionId === requestedSessionId) || null;
      const actorQuery = normalizeText(requestedActorId!);
      return (
        items.find((t) =>
          [t.actorExternalId, t.phone, t.displayName, compactActorId(t)]
            .map(normalizeText)
            .some((v) => v.includes(actorQuery)),
        ) || null
      );
    };

    const requested = findRequestedThread(threads);
    if (requested) {
      const status = String(requested.threadStatus || "").toUpperCase();
      dispatchSelection({
        type: "patch",
        patch: {
          statusView: status === "ARCHIVED" ? "ARCHIVED" : status === "CLOSED" ? "CLOSED" : "OPEN",
          chatManuallyClosed: false,
          selectedSessionId: requested.sessionId,
          selectedThreadSnapshot: requested,
        },
      });
    }
    setSearchParams({}, { replace: true });
  }, [loadingThreads, threads, requestedSessionId, requestedActorId, setSearchParams]);

  useEffect(() => {
    setActiveThread(selectedSessionId);
    return () => setActiveThread(null);
  }, [selectedSessionId, setActiveThread]);

  // ── Acciones ─────────────────────────────────────────────────────────────────

  const selectThread = (sessionId: string, showDetail = false) => {
    dispatchSelection({ type: "select", thread: threads.find((t) => t.sessionId === sessionId) || null, showDetail });
  };

  const closeChat = () => {
    dispatchSelection({ type: "close" });
  };

  const onSelectionPatch = (patch: Partial<SelectionState>) => dispatchSelection({ type: "patch", patch });
  const onSelectThread = (thread: MetaInboxThread | null, showDetail?: boolean) =>
    dispatchSelection({ type: "select", thread, showDetail });

  const actions = useThreadActions({
    selectedThread,
    mergeThread,
    setError,
    onSelectionPatch,
    onSelectThread,
    canManageAssignments,
    currentUserId,
  });

  return {
    threads,
    messages,
    selectedThread,
    selectedSessionId,
    selectedWhatsappBlocked: actions.selectedWhatsappBlocked,
    showContactPanel,
    loadingThreads,
    loadingMessages,
    sending: actions.sending,
    savingThreadControl: actions.savingThreadControl,
    reopeningThread: actions.reopeningThread,
    claimingThread: actions.claimingThread,
    releasingThread: actions.releasingThread,
    assigningThread: actions.assigningThread,
    updatingWhatsappBlock: actions.updatingWhatsappBlock,
    whatsappBlockFeedback: actions.whatsappBlockFeedback,
    error,
    statusView,
    setStatusView,
    searchQuery,
    setSearchQuery,
    providerFilter,
    setProviderFilter,
    attentionFilter,
    setAttentionFilter,
    assignmentView,
    setAssignmentView,
    filteredThreads,
    getUnreadCount,
    hasNextPage: !!hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
    openMenuForSessionId,
    setOpenMenuForSessionId,
    detailSessionId,
    setDetailSessionId,
    mobileShowChat,
    setMobileShowChat,
    nowTick,
    queueAlertSummary,
    hasControlAgentes,
    selectThread,
    closeChat,
    mergeThread,
    handleSend: actions.handleSend,
    handleSendMedia: actions.handleSendMedia,
    handleSendSticker: actions.handleSendSticker,
    handleThreadControlChange: actions.handleThreadControlChange,
    handleReopenThread: actions.handleReopenThread,
    handleClaimThread: actions.handleClaimThread,
    canClaimSelectedThread: actions.canClaimSelectedThread,
    handleReleaseThread: actions.handleReleaseThread,
    handleCreateNewAttention: actions.handleCreateNewAttention,
    handleAssignThread: actions.handleAssignThread,
    canReleaseSelectedThread: actions.canReleaseSelectedThread,
    canManualAssignSelectedThread: actions.canManualAssignSelectedThread,
    selectedThreadIsHumanQueue,
    selectedThreadQueueAlertLevel,
    assignmentUsers: actions.assignmentUsers,
    handleWhatsappBlockStatus: actions.handleWhatsappBlockStatus,
  };
}
