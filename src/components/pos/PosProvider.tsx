"use client";

import { createContext, startTransition, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { authenticate, demoAccessEnabled, homeForRole, readSession, writeSession } from "@/lib/pos/auth";
import { runCommand } from "@/lib/pos/commands";
import { clientDemoEnabled, missingBackendMessage, supabasePublicConfigured } from "@/lib/pos/config";
import type { Actor, OpResult } from "@/lib/pos/ops";
import { posRepository } from "@/lib/pos/repository";
import { accountById, branchById, openShift } from "@/lib/pos/select";
import type { Account, AttendanceMark, Branch, CartLine, PosDatabase, SessionUser, Shift } from "@/lib/pos/types";

type Status = "loading" | "ready" | "error";
type SyncState = "live" | "stale" | "failed" | "demo";

interface PosContextValue {
  status: Status;
  error: string | null;
  db: PosDatabase | null;
  session: SessionUser | null;
  account: Account | null;
  branch: Branch | null;
  shift: Shift | null;
  demo: boolean;
  live: boolean;
  syncState: SyncState;
  lastSyncAt: string | null;
  checkoutLocked: boolean;
  retry: () => void;
  resetDemo: () => void;
  refresh: () => void;
  signIn: (username: string, password: string) => Promise<{ ok: true } | { ok: false; error: string }>;
  signOut: () => Promise<void>;
  addToCart: (branchId: string, itemId: string, kind: CartLine["kind"]) => void;
  setCartQty: (lineId: string, quantity: number) => void;
  markAttendance: (kind: AttendanceMark["kind"]) => void;
  run: <T>(operation: (db: PosDatabase, actor: Actor) => OpResult<T>) => OpResult<T>;
  command: <T>(name: string, payload: Record<string, unknown>) => Promise<OpResult<T>>;
}

const PosContext = createContext<PosContextValue | null>(null);
const CART_KEY = "tt-pos-cart";

function validSession(db: PosDatabase, session: SessionUser | null): SessionUser | null {
  if (!session) return null;
  const account = accountById(db, session.accountId);
  if (!account || !account.active) return null;
  return session;
}

function readCarts(): CartLine[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.sessionStorage.getItem(CART_KEY);
    return raw ? (JSON.parse(raw) as CartLine[]) : [];
  } catch {
    return [];
  }
}

function writeCarts(carts: CartLine[]) {
  if (typeof window === "undefined") return;
  window.sessionStorage.setItem(CART_KEY, JSON.stringify(carts));
}

export function PosProvider({ children }: { children: React.ReactNode }) {
  const live = supabasePublicConfigured();
  const demo = clientDemoEnabled();
  const [status, setStatus] = useState<Status>("loading");
  const [error, setError] = useState<string | null>(null);
  const [db, setDb] = useState<PosDatabase | null>(null);
  const [session, setSession] = useState<SessionUser | null>(null);
  const [syncState, setSyncState] = useState<SyncState>(live ? "stale" : demo ? "demo" : "failed");
  const [lastSyncAt, setLastSyncAt] = useState<string | null>(null);
  const liveHydrateId = useRef(0);
  const refreshScheduled = useRef<ReturnType<typeof setTimeout> | null>(null);

  const hydrateLive = useCallback(async (_options?: { background?: boolean }) => {
    const hydrateId = ++liveHydrateId.current;
    const sessionResponse = await fetch("/api/pos/session", { cache: "no-store" });
    if (hydrateId !== liveHydrateId.current) return;
    if (sessionResponse.status === 401) {
      startTransition(() => {
        setDb(null);
        setSession(null);
        setError(null);
        setStatus("ready");
        setSyncState("live");
      });
      return;
    }
    if (!sessionResponse.ok) {
      const body = (await sessionResponse.json().catch(() => null)) as { error?: string } | null;
      throw new Error(body?.error ?? "Live sign-in could not be checked. Sample data was not loaded.");
    }
    const sessionBody = (await sessionResponse.json()) as { account: Account; signedInAt: string };
    const snapshotResponse = await fetch("/api/pos/snapshot", { cache: "no-store" });
    if (hydrateId !== liveHydrateId.current) return;
    const snapshotBody = (await snapshotResponse.json()) as { ok: boolean; db?: PosDatabase; error?: string; syncedAt?: string };
    if (!snapshotResponse.ok || !snapshotBody.ok || !snapshotBody.db) {
      throw new Error(snapshotBody.error ?? "Branch records could not be loaded. Sample data was not loaded.");
    }
    const next = { ...snapshotBody.db, carts: readCarts() };
    const nextSession = { accountId: sessionBody.account.id, signedInAt: sessionBody.signedInAt };
    const syncedAt = snapshotBody.syncedAt ?? new Date().toISOString();
    startTransition(() => {
      setDb(next);
      setSession(nextSession);
      setLastSyncAt(syncedAt);
      setSyncState("live");
      setError(null);
      setStatus("ready");
    });
  }, []);

  const scheduleLiveRefresh = useCallback(() => {
    if (typeof document !== "undefined" && document.hidden) return;
    if (refreshScheduled.current) return;
    refreshScheduled.current = setTimeout(() => {
      refreshScheduled.current = null;
      void hydrateLive({ background: true }).catch(() => setSyncState("stale"));
    }, 2000);
  }, [hydrateLive]);

  const hydrate = useCallback(() => {
    if (live) {
      if (!db) setStatus("loading");
      void hydrateLive().catch((cause) => {
        setDb(null);
        setSession(null);
        setError(cause instanceof Error ? cause.message : "Branch records could not be loaded.");
        setSyncState("failed");
        setStatus("error");
      });
      return;
    }
    if (!demo) {
      setDb(null);
      setSession(null);
      setError(missingBackendMessage());
      setSyncState("failed");
      setStatus("error");
      return;
    }
    try {
      const next = posRepository.read();
      const stored = validSession(next, readSession());
      if (!stored) writeSession(null);
      setDb(next);
      setSession(stored);
      setError(null);
      setSyncState("demo");
      setStatus("ready");
    } catch (cause) {
      setDb(null);
      setSession(null);
      setError(cause instanceof Error ? cause.message : "Demo data could not be read.");
      setStatus("error");
    }
  }, [db, demo, hydrateLive, live]);

  useEffect(() => {
    // Browser storage and the session cookie are only available after mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- hydrate the selected backend
    hydrate();
  }, [hydrate]);

  useEffect(() => {
    if (!live || !session) return;
    const source = new EventSource("/api/pos/events");
    const refreshNow = () => scheduleLiveRefresh();
    source.addEventListener("change", refreshNow);
    source.onerror = () => {
      setSyncState("stale");
      refreshNow();
    };
    const onOnline = () => refreshNow();
    const onVisible = () => {
      if (!document.hidden) refreshNow();
    };
    window.addEventListener("online", onOnline);
    document.addEventListener("visibilitychange", onVisible);
    const timer = window.setInterval(() => {
      setLastSyncAt((current) => {
        if (current && Date.now() - new Date(current).getTime() > 60_000) setSyncState("stale");
        return current;
      });
    }, 20_000);
    return () => {
      source.close();
      window.removeEventListener("online", onOnline);
      document.removeEventListener("visibilitychange", onVisible);
      window.clearInterval(timer);
      if (refreshScheduled.current) {
        clearTimeout(refreshScheduled.current);
        refreshScheduled.current = null;
      }
    };
  }, [live, scheduleLiveRefresh, session]);

  const commit = useCallback((next: PosDatabase) => {
    if (next.backend === "demo") posRepository.persist(next);
    else writeCarts(next.carts);
    setDb(next);
  }, []);

  const resetDemo = useCallback(() => {
    if (!demo) return;
    const next = posRepository.reset();
    setDb(next);
    setError(null);
    setStatus("ready");
    setSession((current) => validSession(next, current));
  }, [demo]);

  const refresh = useCallback(() => {
    if (live) {
      void hydrateLive().catch(() => setSyncState("failed"));
      return;
    }
    setDb((current) => {
      if (!current) return current;
      return posRepository.refresh(current);
    });
  }, [hydrateLive, live]);

  const signIn = useCallback(
    async (username: string, password: string) => {
      if (live) {
        const response = await fetch("/api/pos/login", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ username, password }),
        });
        const body = (await response.json()) as { ok: boolean; error?: string; accountId?: string };
        if (!response.ok || !body.ok || !body.accountId) {
          return { ok: false as const, error: body.error ?? "That username or password is not valid." };
        }
        await hydrateLive();
        return { ok: true as const };
      }
      if (!demo) return { ok: false as const, error: missingBackendMessage() };
      if (!db) return { ok: false as const, error: error ?? "Demo data is not ready." };
      const result = authenticate({
        username,
        password,
        db,
        demoEnabled: demoAccessEnabled(),
      });
      if (!result.ok) return result;
      writeSession(result.session);
      setSession(result.session);
      return { ok: true as const };
    },
    [db, demo, error, hydrateLive, live],
  );

  const signOut = useCallback(async () => {
    if (live) await fetch("/api/pos/logout", { method: "POST" });
    writeSession(null);
    writeCarts([]);
    setSession(null);
    if (live) setDb(null);
  }, [live]);

  const addToCart = useCallback(
    (branchId: string, itemId: string, kind: CartLine["kind"]) => {
      if (!db) return;
      const existing = db.carts.find((line) => line.branchId === branchId && line.itemId === itemId);
      const carts = existing
        ? db.carts.map((line) => (line.id === existing.id ? { ...line, quantity: line.quantity + 1 } : line))
        : [...db.carts, { id: crypto.randomUUID(), branchId, itemId, kind, quantity: 1 }];
      commit({ ...db, carts });
    },
    [commit, db],
  );

  const setCartQty = useCallback(
    (lineId: string, quantity: number) => {
      if (!db) return;
      const carts =
        quantity <= 0 ? db.carts.filter((line) => line.id !== lineId) : db.carts.map((line) => (line.id === lineId ? { ...line, quantity } : line));
      commit({ ...db, carts });
    },
    [commit, db],
  );

  const command = useCallback(
    async <T,>(name: string, payload: Record<string, unknown>): Promise<OpResult<T>> => {
      if (!session) return { ok: false, error: "Sign in before changing records." };
      if (live) {
        if (syncState === "failed") return { ok: false, error: "Checkout and other changes are paused until the last confirmed records reload." };
        const operationId = typeof payload.operationId === "string" ? payload.operationId : crypto.randomUUID();
        try {
          const response = await fetch("/api/pos/operation", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ name, payload: { ...payload, operationId }, operationId }),
          });
          const body = (await response.json()) as { ok: boolean; error?: string; data?: T; db?: PosDatabase; alternatives?: OpResult<T> extends { alternatives?: infer A } ? A : never };
          if (!response.ok || !body.ok) {
            if (name === "takePayment") {
              const replay = await fetch(`/api/pos/operation?operationId=${encodeURIComponent(operationId)}`, { cache: "no-store" });
              if (replay.ok) {
                const stored = (await replay.json()) as { ok: boolean; data?: T };
                if (stored.ok) {
                  await hydrateLive();
                  return { ok: true, db: db as PosDatabase, data: stored.data as T };
                }
              }
            }
            return { ok: false, error: body.error ?? "The change was not confirmed.", alternatives: body.alternatives };
          }
          if (body.db) {
            const next = { ...body.db, carts: name === "takePayment" ? readCarts().filter((line) => line.branchId !== payload.branchId) : readCarts() };
            writeCarts(next.carts);
            setDb(next);
            setLastSyncAt(new Date().toISOString());
            setSyncState("live");
          }
          return { ok: true, db: body.db ?? (db as PosDatabase), data: body.data as T };
        } catch {
          setSyncState("failed");
          if (name === "takePayment") {
            const replay = await fetch(`/api/pos/operation?operationId=${encodeURIComponent(operationId)}`, { cache: "no-store" }).catch(() => null);
            if (replay?.ok) {
              const stored = (await replay.json()) as { ok: boolean; data?: T };
              if (stored.ok) return { ok: true, db: db as PosDatabase, data: stored.data as T };
            }
          }
          return { ok: false, error: "The change could not be confirmed. Retry with the same operation if you are unsure." };
        }
      }
      if (!db) return { ok: false, error: "Sign in before changing records." };
      const current = accountById(db, session.accountId);
      if (!current) return { ok: false, error: "This account is no longer active." };
      const result = runCommand(db, {
        accountId: current.id,
        role: current.role,
        branchId: current.branchId,
        therapistId: current.therapistId,
      }, name, payload);
      if (result.ok) commit(result.db);
      return result as OpResult<T>;
    },
    [commit, db, hydrateLive, live, session, syncState],
  );

  const run = useCallback(
    <T,>(operation: (database: PosDatabase, actor: Actor) => OpResult<T>): OpResult<T> => {
      if (live) return { ok: false, error: "Live changes must use a named operation." };
      if (!db || !session) return { ok: false, error: "Sign in before changing records." };
      const current = accountById(db, session.accountId);
      if (!current) return { ok: false, error: "This account is no longer active." };
      const result = operation(db, {
        accountId: current.id,
        role: current.role,
        branchId: current.branchId,
        therapistId: current.therapistId,
      });
      if (result.ok) commit(result.db);
      return result;
    },
    [commit, db, live, session],
  );

  const markAttendance = useCallback(
    (kind: AttendanceMark["kind"]) => {
      void command("markAttendance", { kind });
    },
    [command],
  );

  const account = db && session ? accountById(db, session.accountId) : session && live ? null : null;
  const branch = db ? branchById(db, account?.branchId ?? null) : null;
  const shift = db && account ? openShift(db, account.id) : null;
  const checkoutLocked = live && syncState !== "live";

  const value = useMemo<PosContextValue>(
    () => ({
      status,
      error,
      db,
      session,
      account,
      branch,
      shift,
      demo,
      live,
      syncState,
      lastSyncAt,
      checkoutLocked,
      retry: hydrate,
      resetDemo,
      refresh,
      signIn,
      signOut,
      addToCart,
      setCartQty,
      markAttendance,
      run,
      command,
    }),
    [
      status,
      error,
      db,
      session,
      account,
      branch,
      shift,
      demo,
      live,
      syncState,
      lastSyncAt,
      checkoutLocked,
      hydrate,
      resetDemo,
      refresh,
      signIn,
      signOut,
      addToCart,
      setCartQty,
      markAttendance,
      run,
      command,
    ],
  );

  return <PosContext.Provider value={value}>{children}</PosContext.Provider>;
}

export function usePos(): PosContextValue {
  const value = useContext(PosContext);
  if (!value) throw new Error("usePos must be used within PosProvider");
  return value;
}

export { homeForRole };
