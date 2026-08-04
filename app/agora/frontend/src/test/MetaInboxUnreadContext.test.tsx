import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { createElement } from "react";
import { MetaInboxUnreadProvider, useMetaInboxUnread } from "@/modules/metaInbox/context/MetaInboxUnreadContext";

const mockConnectSocket = vi.fn();
const mockOnMessageNew = vi.fn();
const mockOffMessageNew = vi.fn();
let storageState: Record<string, string> = {};

vi.mock("@/services/socket", () => ({
  connectSocket: () => mockConnectSocket(),
  onMetaInboxMessageNew: (cb: unknown) => mockOnMessageNew(cb),
  offMetaInboxMessageNew: () => mockOffMessageNew(),
}));

vi.mock("@/context/SessionContext", () => ({
  useSession: () => ({
    user: {
      id: 7,
      username: "superadmin",
      rol: "superadmin",
      permisos: [],
      features: { superadmin: true },
    },
    loading: false,
    refresh: vi.fn(),
    clear: vi.fn(),
  }),
}));

function TestMetaInboxUnreadWrapper({
  children,
}: {
  children: React.ReactNode;
}) {
  return createElement(MetaInboxUnreadProvider, null, children);
}

function createWrapper() {
  return TestMetaInboxUnreadWrapper;
}

describe("MetaInboxUnreadContext", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    storageState = {};
    vi.stubGlobal("localStorage", {
      getItem: vi.fn((key: string) => storageState[key] ?? null),
      setItem: vi.fn((key: string, value: string) => {
        storageState[key] = value;
      }),
      removeItem: vi.fn((key: string) => {
        delete storageState[key];
      }),
      clear: vi.fn(() => {
        storageState = {};
      }),
    });
  });

  it("incrementa el unread del thread cuando llega un mensaje entrante", () => {
    const { result } = renderHook(() => useMetaInboxUnread(), { wrapper: createWrapper() });

    const handler = mockOnMessageNew.mock.calls[0]?.[0] as ((payload: unknown) => void) | undefined;
    act(() => {
      handler?.({ sessionId: "sess-1", direction: "INCOMING", eventKind: "message" });
    });

    expect(result.current.getUnreadCount("sess-1")).toBe(1);
    expect(result.current.hasUnreadThreads).toBe(true);
  });

  it("no incrementa el unread del thread activo", () => {
    const { result } = renderHook(() => useMetaInboxUnread(), { wrapper: createWrapper() });
    const handler = mockOnMessageNew.mock.calls[0]?.[0] as ((payload: unknown) => void) | undefined;

    act(() => {
      result.current.setActiveThread("sess-1");
      handler?.({ sessionId: "sess-1", direction: "INCOMING", eventKind: "message" });
    });

    expect(result.current.getUnreadCount("sess-1")).toBe(0);
  });

  it("persiste el unread y lo limpia al abrir el chat", () => {
    const { result, unmount } = renderHook(() => useMetaInboxUnread(), { wrapper: createWrapper() });
    const handler = mockOnMessageNew.mock.calls[0]?.[0] as ((payload: unknown) => void) | undefined;

    act(() => {
      handler?.({ sessionId: "sess-9", direction: "INCOMING", eventKind: "message" });
      handler?.({ sessionId: "sess-9", direction: "INCOMING", eventKind: "message" });
    });

    expect(result.current.getUnreadCount("sess-9")).toBe(2);
    unmount();

    const { result: persisted } = renderHook(() => useMetaInboxUnread(), { wrapper: createWrapper() });
    expect(persisted.current.getUnreadCount("sess-9")).toBe(2);

    act(() => {
      persisted.current.setActiveThread("sess-9");
    });

    expect(persisted.current.getUnreadCount("sess-9")).toBe(0);
    expect(persisted.current.hasUnreadThreads).toBe(false);
  });
});
