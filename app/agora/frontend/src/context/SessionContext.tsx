import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { getMe, type MeProfile } from "@/services/profileService";

interface SessionCtx {
  user: MeProfile | null;
  loading: boolean;
  refresh: () => Promise<void>;
  clear: () => void;
}

const SessionContext = createContext<SessionCtx>({
  user: null,
  loading: true,
  refresh: async () => {},
  clear: () => {},
});

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<MeProfile | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const me = await getMe();
      setUser(me);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  const clear = useCallback(() => {
    setUser(null);
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const value = useMemo(() => ({ user, loading, refresh, clear }), [user, loading, refresh, clear]);

  return (
    <SessionContext.Provider value={value}>
      {children}
    </SessionContext.Provider>
  );
}

export function useSession() {
  return use(SessionContext);
}
