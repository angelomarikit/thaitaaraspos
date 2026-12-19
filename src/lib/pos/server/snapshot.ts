import "server-only";

import { mapSnapshot } from "@/lib/pos/map-snapshot";
import { redactForRole } from "@/lib/pos/redact";
import { createServiceClient } from "@/lib/pos/server/clients";
import type { ServerActor } from "@/lib/pos/server/session";
import type { PosDatabase } from "@/lib/pos/types";

async function rows(table: string): Promise<Record<string, unknown>[]> {
  const service = createServiceClient();
  const result = await service.from(table).select("*");
  if (result.error) throw new Error(result.error.message);
  return (result.data ?? []) as Record<string, unknown>[];
}

export async function loadLiveSnapshot(actor: ServerActor): Promise<PosDatabase> {
  const service = createServiceClient();
  const [
    branches,
    accounts,
    shifts,
    services,
    serviceBranches,
    recipes,
    products,
    therapists,
    schedules,
    rooms,
    customers,
    bookings,
    sessions,
    payments,
    ticketLines,
    refunds,
    stock,
    movements,
    transfers,
    activity,
    queue,
    attendance,
    expenses,
    commissionRules,
    commissionAdjustments,
    smsTemplates,
    smsQueue,
    clearances,
  ] = await Promise.all([
    rows("pos_branches"),
    rows("pos_accounts"),
    rows("pos_shifts"),
    rows("pos_services"),
    rows("pos_service_branches"),
    rows("pos_recipes"),
    rows("pos_products"),
    rows("pos_therapists"),
    rows("pos_schedules"),
    rows("pos_rooms"),
    rows("pos_customers"),
    rows("pos_bookings"),
    rows("pos_sessions"),
    rows("pos_payments"),
    rows("pos_ticket_lines"),
    rows("pos_refunds"),
    rows("pos_stock"),
    rows("pos_stock_movements"),
    rows("pos_transfers"),
    rows("pos_audit_events"),
    rows("pos_queue"),
    rows("pos_attendance"),
    rows("pos_expenses"),
    rows("pos_commission_rules"),
    rows("pos_commission_adjustments"),
    rows("pos_sms_templates"),
    rows("pos_sms_queue"),
    rows("pos_clearances"),
  ]);

  const photoUrls: Record<string, string> = {};
  for (const therapist of therapists) {
    const path = typeof therapist.photo_path === "string" ? therapist.photo_path : null;
    if (!path) continue;
    const branchId = String(therapist.branch_id ?? "");
    const therapistId = String(therapist.id ?? "");
    const allowed =
      actor.account.role === "owner" ||
      actor.account.branchId === branchId ||
      (actor.account.role === "staff" && actor.account.therapistId === therapistId);
    if (!allowed) continue;
    if (actor.account.role === "staff" && actor.account.therapistId !== therapistId) continue;
    const signed = await service.storage.from("pos-therapist-photos").createSignedUrl(path, 60);
    if (signed.data?.signedUrl) photoUrls[path] = signed.data.signedUrl;
  }

  const db = mapSnapshot({
    branches,
    accounts: actor.account.role === "owner" ? accounts : accounts.filter((row) => row.id === actor.account.id),
    shifts,
    services,
    serviceBranches,
    recipes,
    products,
    therapists,
    schedules,
    rooms,
    customers,
    bookings,
    sessions,
    payments,
    ticketLines,
    refunds,
    stock,
    movements,
    transfers,
    activity,
    queue,
    attendance,
    expenses,
    commissionRules,
    commissionAdjustments,
    smsTemplates,
    smsQueue,
    clearances,
    photoUrls,
  });

  if (actor.account.role === "receptionist" && actor.account.branchId) {
    const branchId = actor.account.branchId;
    db.bookings = db.bookings.filter((row) => row.branchId === branchId);
    db.sessions = db.sessions.filter((row) => row.branchId === branchId);
    db.payments = db.payments.filter((row) => row.branchId === branchId);
    db.refunds = db.refunds.filter((row) => row.branchId === branchId);
    db.stock = db.stock.filter((row) => row.branchId === branchId);
    db.movements = db.movements.filter((row) => row.branchId === branchId);
    db.therapists = db.therapists.filter((row) => row.branchId === branchId);
    db.rooms = db.rooms.filter((row) => row.branchId === branchId);
    db.queue = db.queue.filter((row) => row.branchId === branchId);
    db.activity = db.activity.filter((row) => row.branchId === branchId);
  }

  return redactForRole(db, actor.account.role, actor.account.therapistId);
}

export async function loadWriterSnapshot(): Promise<PosDatabase> {
  const ownerActor: ServerActor = {
    authUserId: "service",
    account: {
      id: "service",
      username: "service",
      displayName: "Service",
      role: "owner",
      branchId: null,
      therapistId: null,
      active: true,
      synthetic: false,
    },
  };
  return loadLiveSnapshot(ownerActor);
}
