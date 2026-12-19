import { homeForRole } from "@/lib/pos/auth";
import { buildOwnerReport } from "@/lib/pos/reports";
import { persistDatabase, readDatabase, refreshDatabase, resetDatabase } from "@/lib/pos/storage";
import type { PosDatabase, ResolvedRange } from "@/lib/pos/types";

/**
 * Data access seam for accounts, branches, catalog, schedules, bookings,
 * sessions, payments, stock movements, and reports.
 *
 * Phase 1 always returns the local demo adapter. Do not swap in Supabase here.
 * A later adapter must implement this same interface and must not silently
 * fall back to sample data.
 */
export interface PosRepository {
  readonly backend: "demo" | "supabase";
  read(now?: Date): PosDatabase;
  persist(db: PosDatabase): void;
  refresh(db: PosDatabase, now?: Date): PosDatabase;
  reset(now?: Date): PosDatabase;
  accounts(db: PosDatabase): PosDatabase["accounts"];
  branches(db: PosDatabase): PosDatabase["branches"];
  catalog(db: PosDatabase): { services: PosDatabase["services"]; products: PosDatabase["products"] };
  schedules(db: PosDatabase): PosDatabase["schedules"];
  bookings(db: PosDatabase, branchId?: string): PosDatabase["bookings"];
  sessions(db: PosDatabase, branchId?: string): PosDatabase["sessions"];
  payments(db: PosDatabase): { payments: PosDatabase["payments"]; refunds: PosDatabase["refunds"] };
  stock(db: PosDatabase): {
    levels: PosDatabase["stock"];
    movements: PosDatabase["movements"];
    transfers: PosDatabase["transfers"];
  };
  reports(db: PosDatabase, range: ResolvedRange): ReturnType<typeof buildOwnerReport>;
}

function byBranch<T extends { branchId: string }>(rows: T[], branchId?: string): T[] {
  if (!branchId) return rows;
  return rows.filter((row) => row.branchId === branchId);
}

export const posRepository: PosRepository = {
  backend: "demo",
  read: (now) => readDatabase(now),
  persist: (db) => persistDatabase(db),
  refresh: (db, now) => refreshDatabase(db, now),
  reset: (now) => resetDatabase(now),
  accounts: (db) => db.accounts,
  branches: (db) => db.branches.filter((branch) => branch.posEnabled),
  catalog: (db) => ({ services: db.services, products: db.products }),
  schedules: (db) => db.schedules,
  bookings: (db, branchId) => byBranch(db.bookings, branchId),
  sessions: (db, branchId) => byBranch(db.sessions, branchId),
  payments: (db) => ({ payments: db.payments, refunds: db.refunds }),
  stock: (db) => ({ levels: db.stock, movements: db.movements, transfers: db.transfers }),
  reports: (db, range) => buildOwnerReport(db, range),
};

export { homeForRole };
