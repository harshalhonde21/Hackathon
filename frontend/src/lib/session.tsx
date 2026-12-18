"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { api, type Business } from "./api";

/**
 * Hackathon demo has no login: you pick which business you are "acting as"
 * (a factory raising requests or a dealer answering them). Stored locally.
 */
interface Session {
  businesses: Business[];
  current: Business | null;
  setCurrentId: (id: string) => void;
  refreshBusinesses: () => Promise<void>;
  aiEnabled: boolean;
  aiModel: string | null;
  loading: boolean;
  error: string | null;
}

const SessionContext = createContext<Session | null>(null);
const KEY = "sparenear:actingAs";

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [currentId, setCurrentIdState] = useState<string | null>(null);
  const [meta, setMeta] = useState<{ aiEnabled: boolean; model: string | null }>({ aiEnabled: false, model: null });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const applyBusinesses = useCallback((list: Business[]) => {
    setBusinesses(list);
    // ?as=<businessId> in the URL picks the business (handy for a two-window demo).
    const fromUrl = new URLSearchParams(window.location.search).get("as");
    if (fromUrl && list.some((b) => b.id === fromUrl)) localStorage.setItem(KEY, fromUrl);
    setCurrentIdState((prev) => {
      if (fromUrl && list.some((b) => b.id === fromUrl)) return fromUrl;
      const saved = prev ?? localStorage.getItem(KEY);
      if (saved && list.some((b) => b.id === saved)) return saved;
      // Default: the first factory, so the "find a part" story works out of the box.
      return list.find((b) => b.type === "FACTORY")?.id ?? list[0]?.id ?? null;
    });
  }, []);

  const refreshBusinesses = useCallback(() => api.businesses().then(applyBusinesses), [applyBusinesses]);

  useEffect(() => {
    let alive = true;
    Promise.all([api.businesses().then((l) => alive && applyBusinesses(l)), api.meta().then((m) => alive && setMeta(m))])
      .catch((e: Error) => alive && setError(e.message))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [applyBusinesses]);

  const setCurrentId = useCallback((id: string) => {
    localStorage.setItem(KEY, id);
    setCurrentIdState(id);
  }, []);

  const value = useMemo<Session>(
    () => ({
      businesses,
      current: businesses.find((b) => b.id === currentId) ?? null,
      setCurrentId,
      refreshBusinesses,
      aiEnabled: meta.aiEnabled,
      aiModel: meta.model,
      loading,
      error,
    }),
    [businesses, currentId, setCurrentId, refreshBusinesses, meta, loading, error],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

const noop = () => () => {};

/**
 * True only after this component has hydrated. During hydration React uses
 * the server snapshot (false), so the first client render matches the HTML.
 */
export function useHydrated() {
  return useSyncExternalStore(
    noop,
    () => true,
    () => false,
  );
}

export function useSession(): Session {
  const s = useContext(SessionContext);
  if (!s) throw new Error("useSession must be used inside SessionProvider");
  const hydrated = useHydrated();
  // Parts of the page inside <Suspense> hydrate later than the provider, when
  // the session may already be loaded. Until each component has hydrated it
  // sees the same empty session the server rendered, then updates right after.
  const initial = useMemo<Session>(
    () => ({ ...s, businesses: [], current: null, aiEnabled: false, aiModel: null, loading: true, error: null }),
    [s],
  );
  return hydrated ? s : initial;
}
