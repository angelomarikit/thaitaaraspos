import type { PosDatabase } from "@/lib/pos/types";

/** Staff may see assigned work. Payments, refunds, and customer phones stay hidden. */
export function redactForRole(db: PosDatabase, role: "owner" | "receptionist" | "staff", therapistId: string | null): PosDatabase {
  if (role !== "staff") return db;
  const assignedCustomerIds = new Set(
    db.bookings.filter((booking) => booking.therapistId === therapistId).map((booking) => booking.customerId),
  );
  db.sessions
    .filter((session) => session.therapistId === therapistId)
    .forEach((session) => assignedCustomerIds.add(session.customerId));
  return {
    ...db,
    accounts: db.accounts.filter((account) => account.therapistId === therapistId || account.role === "staff"),
    payments: [],
    refunds: [],
    expenses: [],
    commissionRules: [],
    commissionAdjustments: [],
    customers: db.customers
      .filter((customer) => assignedCustomerIds.has(customer.id))
      .map((customer) => ({ ...customer, phone: "" })),
    bookings: db.bookings.filter((booking) => booking.therapistId === therapistId),
    sessions: db.sessions.filter((session) => session.therapistId === therapistId),
  };
}
