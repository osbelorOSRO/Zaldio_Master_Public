import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useSession } from "@/context/SessionContext";
import { useMetaInboxUnreadRealtime } from "@/context/realtime/useMetaInboxUnreadRealtime";
import { storage } from "@/lib/storage";
import type { InboxRealtimePayload } from "../types";

type UnreadBySession = Record<string, number>;
type UnreadByUser = Record<string, UnreadBySession>;

interface MetaInboxUnreadContextValue {
  unreadBySession: UnreadBySession;
  activeSessionId: string | null;
  hasUnreadThreads: boolean;
  getUnreadCount: (sessionId: string) => number;
  setActiveThread: (sessionId: string | null) => void;
  markThreadRead: (sessionId: string | null) => void;
}

const MetaInboxUnreadContext = createContext<MetaInboxUnreadContextValue | null>(null);

const emptyUnreadByUser = (): UnreadByUser => ({});

const loadUnreadByUser = (): UnreadByUser => {
  try {
    const raw = storage.getMetaInboxUnreadByUser();
    if (!raw) return emptyUnreadByUser();
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === "object" ? (parsed as UnreadByUser) : emptyUnreadByUser();
  } catch {
    return emptyUnreadByUser();
  }
};

export function MetaInboxUnreadProvider({ children }: { children: ReactNode }) {
  const { user, loading } = useSession();
  const [unreadByUser, setUnreadByUser] = useState<UnreadByUser>(() => loadUnreadByUser());
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const activeSessionIdRef = useRef<string | null>(null);

  const userStorageKey = user ? String(user.id) : null;
  const unreadBySession = useMemo<UnreadBySession>(() => {
    if (!userStorageKey) return {};
    return unreadByUser[userStorageKey] || {};
  }, [unreadByUser, userStorageKey]);

  useEffect(() => {
    if (loading) return;
    setUnreadByUser(loadUnreadByUser());
  }, [loading, userStorageKey]);

  useEffect(() => {
    if (loading) return;
    if (!userStorageKey) {
      setActiveSessionId(null);
    }
  }, [loading, userStorageKey]);

  useEffect(() => {
    activeSessionIdRef.current = activeSessionId;
  }, [activeSessionId]);

  useEffect(() => {
    try {
      storage.setMetaInboxUnreadByUser(JSON.stringify(unreadByUser));
    } catch {
      // noop
    }
  }, [unreadByUser]);

  const markThreadRead = useCallback(
    (sessionId: string | null) => {
      if (!userStorageKey || !sessionId) return;
      setUnreadByUser((prev) => {
        const currentForUser = prev[userStorageKey] || {};
        if (!(sessionId in currentForUser)) return prev;
        const nextForUser = { ...currentForUser };
        delete nextForUser[sessionId];
        return { ...prev, [userStorageKey]: nextForUser };
      });
    },
    [userStorageKey],
  );

  const setActiveThread = useCallback(
    (sessionId: string | null) => {
      activeSessionIdRef.current = sessionId;
      setActiveSessionId(sessionId);
      if (sessionId) markThreadRead(sessionId);
    },
    [markThreadRead],
  );

  const handleIncomingMessage = useCallback(
    (payload: InboxRealtimePayload) => {
      const sessionId = typeof payload.sessionId === "string" ? payload.sessionId : "";
      if (!userStorageKey || !sessionId || sessionId === activeSessionIdRef.current) return;

      setUnreadByUser((prev) => {
        const currentForUser = prev[userStorageKey] || {};
        const currentUnread = currentForUser[sessionId] || 0;
        return {
          ...prev,
          [userStorageKey]: {
            ...currentForUser,
            [sessionId]: currentUnread + 1,
          },
        };
      });
    },
    [userStorageKey],
  );

  useMetaInboxUnreadRealtime({
    enabled: !loading && !!user,
    onIncomingMessage: handleIncomingMessage,
  });

  const getUnreadCount = useCallback(
    (sessionId: string) => unreadBySession[sessionId] || 0,
    [unreadBySession],
  );

  const value = useMemo<MetaInboxUnreadContextValue>(
    () => ({
      unreadBySession,
      activeSessionId,
      hasUnreadThreads: Object.keys(unreadBySession).length > 0,
      getUnreadCount,
      setActiveThread,
      markThreadRead,
    }),
    [activeSessionId, getUnreadCount, markThreadRead, setActiveThread, unreadBySession],
  );

  return (
    <MetaInboxUnreadContext.Provider value={value}>
      {children}
    </MetaInboxUnreadContext.Provider>
  );
}

export function useMetaInboxUnread() {
  const ctx = use(MetaInboxUnreadContext);
  if (!ctx) {
    throw new Error("useMetaInboxUnread debe usarse dentro de MetaInboxUnreadProvider");
  }
  return ctx;
}
