import { createSeed, emptyOverlay } from "@/lib/pos/seed";
import type { DemoOverlay, PosDatabase } from "@/lib/pos/types";

export const DEMO_STORAGE_KEY = "tt-pos-demo-v1";

interface DemoSnapshot {
  version: 2;
  database: PosDatabase;
}

function isOverlay(value: unknown): value is DemoOverlay {
  if (!value || typeof value !== "object") return false;
  const overlay = value as DemoOverlay;
  return (
    overlay.version === 1 &&
    Array.isArray(overlay.carts) &&
    Array.isArray(overlay.attendance) &&
    (overlay.lastRefreshAt === null || typeof overlay.lastRefreshAt === "string")
  );
}

function isSnapshot(value: unknown): value is DemoSnapshot {
  if (!value || typeof value !== "object") return false;
  const snapshot = value as DemoSnapshot;
  return snapshot.version === 2 && Boolean(snapshot.database) && snapshot.database.backend === "demo";
}

export function readDatabase(now = new Date()): PosDatabase {
  if (typeof window === "undefined") return createSeed(now, emptyOverlay());
  const raw = window.localStorage.getItem(DEMO_STORAGE_KEY);
  if (!raw) return createSeed(now, emptyOverlay());
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error("Demo data could not be read.");
  }
  if (isSnapshot(parsed)) return parsed.database;
  if (isOverlay(parsed)) return createSeed(now, parsed);
  throw new Error("Demo data is not in a recognized format.");
}

export function persistDatabase(db: PosDatabase) {
  if (typeof window === "undefined") return;
  const snapshot: DemoSnapshot = { version: 2, database: db };
  window.localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(snapshot));
}

export function refreshDatabase(previous: PosDatabase, now = new Date()): PosDatabase {
  const next = { ...previous, lastRefreshAt: now.toISOString() };
  persistDatabase(next);
  return next;
}

export function resetDatabase(now = new Date()): PosDatabase {
  if (typeof window !== "undefined") window.localStorage.removeItem(DEMO_STORAGE_KEY);
  return createSeed(now, emptyOverlay());
}
