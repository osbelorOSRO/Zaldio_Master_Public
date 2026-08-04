import { createElement } from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import type { InfiniteData, QueryClient as QueryClientType } from "@tanstack/react-query";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useThreadRealtime } from "@/modules/metaInbox/hooks/useThreadRealtime";
import { metaInboxKeys } from "@/modules/metaInbox/hooks/metaInboxKeys";
import type { MetaInboxMessage, MetaInboxThread } from "@/types/metaInbox";

const mockConnectSocket = vi.fn();
const mockOnMessageNew = vi.fn();
const mockOffMessageNew = vi.fn();
const mockOnThreadUpsert = vi.fn();
const mockOffThreadUpsert = vi.fn();

let latestMessageHandler: ((payload: Record<string, unknown>) => void) | null = null;
let latestThreadHandler: ((payload: Record<string, unknown>) => void) | null = null;

vi.mock("@/services/socket", () => ({
  connectSocket: () => mockConnectSocket(),
  onMetaInboxMessageNew: (cb: (payload: Record<string, unknown>) => void) => {
    latestMessageHandler = cb;
    mockOnMessageNew(cb);
  },
  offMetaInboxMessageNew: (cb?: (payload: Record<string, unknown>) => void) => {
    if (latestMessageHandler === cb) latestMessageHandler = null;
    mockOffMessageNew(cb);
  },
  onMetaInboxThreadUpsert: (cb: (payload: Record<string, unknown>) => void) => {
    latestThreadHandler = cb;
    mockOnThreadUpsert(cb);
  },
  offMetaInboxThreadUpsert: (cb?: (payload: Record<string, unknown>) => void) => {
    if (latestThreadHandler === cb) latestThreadHandler = null;
    mockOffThreadUpsert(cb);
  },
}));

const makeThread = (overrides: Partial<MetaInboxThread> = {}): MetaInboxThread => ({
  sessionId: "sess-1",
  actorExternalId: "actor-1",
  objectType: "WHATSAPP",
  sourceChannel: "WHATSAPP",
  threadStatus: "OPEN",
  attentionMode: "HUMAN",
  threadStage: "inicio",
  assignedUserId: 1,
  assignedUsername: "oscar",
  assignedDisplayName: "Oscar",
  assignedAt: null,
  assignmentSource: null,
  queueEnteredAt: null,
  queueBusinessAgeMs: 0,
  queueAlertLevel: null,
  queueSlaRunning: false,
  queueSlaPaused: false,
  queueSlaEvaluatedAt: null,
  displayName: "Claudia",
  firstName: "Claudia",
  lastName: null,
  phone: "56911111111",
  rut: null,
  address: null,
  email: null,
  notes: null,
  city: null,
  region: null,
  comuna: null,
  lastMessageText: "Hola",
  lastDirection: "INCOMING",
  lastMessageAt: "2026-07-14T03:00:00.000Z",
  metadata: null,
  ...overrides,
});

const makeInfiniteThreads = (items: MetaInboxThread[]): InfiniteData<MetaInboxThread[], number> => ({
  pages: [items],
  pageParams: [0],
});

function createWrapperAndClient() {
  const qc = new QueryClient({
    defaultOptions: {
      queries: { retry: 0, gcTime: Infinity },
      mutations: { retry: 0 },
    },
  });

  const Wrapper = ({ children }: { children: React.ReactNode }) =>
    createElement(QueryClientProvider, { client: qc }, children);

  return { qc, Wrapper };
}

function readThreadPages(qc: QueryClientType, key: readonly unknown[]) {
  return qc.getQueryData<InfiniteData<MetaInboxThread[], number>>(key)?.pages.flat() ?? [];
}

function readMessages(qc: QueryClientType, sessionId: string) {
  return qc.getQueryData<MetaInboxMessage[]>(metaInboxKeys.messages(sessionId)) ?? [];
}

describe("useThreadRealtime", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    latestMessageHandler = null;
    latestThreadHandler = null;
  });

  it("propaga un thread archivado a la cache de ARCHIVED sin requerir F5", () => {
    const { qc, Wrapper } = createWrapperAndClient();
    const openKey = metaInboxKeys.threads("OPEN", "ALL", "ALL", "ALL");
    const archivedKey = metaInboxKeys.threads("ARCHIVED", "ALL", "ALL", "ALL");

    qc.setQueryData(openKey, makeInfiniteThreads([makeThread({ sessionId: "sess-1", threadStatus: "OPEN" })]));
    qc.setQueryData(archivedKey, makeInfiniteThreads([]));

    renderHook(
      () =>
        useThreadRealtime({
          qc,
          qKey: openKey,
          statusView: "OPEN",
          hasControlAgentes: true,
          currentUserId: 1,
          selectedSessionId: null,
        }),
      { wrapper: Wrapper },
    );

    act(() => {
      latestThreadHandler?.({
        sessionId: "sess-1",
        actorExternalId: "actor-1",
        objectType: "WHATSAPP",
        threadStatus: "ARCHIVED",
        lastMessageText: "Archivado",
        lastMessageAt: "2026-07-14T03:01:00.000Z",
      });
    });

    expect(readThreadPages(qc, openKey)).toHaveLength(0);
    expect(readThreadPages(qc, archivedKey)).toEqual([
      expect.objectContaining({ sessionId: "sess-1", threadStatus: "ARCHIVED" }),
    ]);
  });

  it.fails("renderiza incoming persistido aunque el payload venga sin externalEventId", () => {
    const { qc, Wrapper } = createWrapperAndClient();
    const openKey = metaInboxKeys.threads("OPEN", "ALL", "ALL", "ALL");

    qc.setQueryData(openKey, makeInfiniteThreads([makeThread({ sessionId: "sess-1" })]));

    renderHook(
      () =>
        useThreadRealtime({
          qc,
          qKey: openKey,
          statusView: "OPEN",
          hasControlAgentes: true,
          currentUserId: 1,
          selectedSessionId: "sess-1",
        }),
      { wrapper: Wrapper },
    );

    act(() => {
      latestMessageHandler?.({
        sessionId: "sess-1",
        actorExternalId: "actor-1",
        objectType: "WHATSAPP",
        messageExternalId: "wamid-1",
        direction: "INCOMING",
        contentText: "mensaje sin externalEventId",
        occurredAt: "2026-07-14T03:02:00.000Z",
      });
    });

    expect(readMessages(qc, "sess-1")).toEqual([
      expect.objectContaining({
        sessionId: "sess-1",
        messageExternalId: "wamid-1",
        contentText: "mensaje sin externalEventId",
      }),
    ]);
  });

  it("re-suscribe el listener cuando cambia selectedSessionId y escribe en la nueva conversacion", () => {
    const { qc, Wrapper } = createWrapperAndClient();
    const openKey = metaInboxKeys.threads("OPEN", "ALL", "ALL", "ALL");
    qc.setQueryData(openKey, makeInfiniteThreads([makeThread({ sessionId: "sess-2" })]));

    const { rerender } = renderHook(
      ({ selectedSessionId }) =>
        useThreadRealtime({
          qc,
          qKey: openKey,
          statusView: "OPEN",
          hasControlAgentes: true,
          currentUserId: 1,
          selectedSessionId,
        }),
      {
        initialProps: { selectedSessionId: "sess-1" as string | null },
        wrapper: Wrapper,
      },
    );

    rerender({ selectedSessionId: "sess-2" });

    act(() => {
      latestMessageHandler?.({
        sessionId: "sess-2",
        actorExternalId: "actor-2",
        objectType: "WHATSAPP",
        externalEventId: "evt-2",
        direction: "INCOMING",
        contentText: "hola sess-2",
        occurredAt: "2026-07-14T03:03:00.000Z",
      });
    });

    expect(readMessages(qc, "sess-1")).toHaveLength(0);
    expect(readMessages(qc, "sess-2")).toEqual([
      expect.objectContaining({
        externalEventId: "evt-2",
        sessionId: "sess-2",
        contentText: "hola sess-2",
      }),
    ]);
  });

  it("crea la cache de mensajes del chat activo aunque llegue el primer incoming realtime", () => {
    const { qc, Wrapper } = createWrapperAndClient();
    const openKey = metaInboxKeys.threads("OPEN", "ALL", "ALL", "ALL");
    qc.setQueryData(openKey, makeInfiniteThreads([makeThread({ sessionId: "sess-1" })]));

    renderHook(
      () =>
        useThreadRealtime({
          qc,
          qKey: openKey,
          statusView: "OPEN",
          hasControlAgentes: true,
          currentUserId: 1,
          selectedSessionId: "sess-1",
        }),
      { wrapper: Wrapper },
    );

    act(() => {
      latestMessageHandler?.({
        sessionId: "sess-1",
        actorExternalId: "actor-1",
        objectType: "WHATSAPP",
        externalEventId: "evt-1",
        direction: "INCOMING",
        contentText: "primer incoming",
        occurredAt: "2026-07-14T03:04:00.000Z",
      });
    });

    expect(readMessages(qc, "sess-1")).toEqual([
      expect.objectContaining({
        externalEventId: "evt-1",
        sessionId: "sess-1",
        contentText: "primer incoming",
      }),
    ]);
  });
});
