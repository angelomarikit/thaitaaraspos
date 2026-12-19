import "server-only";

import { createServiceClient } from "@/lib/pos/server/clients";
import type { PosDatabase } from "@/lib/pos/types";

async function upsert(table: string, rows: Record<string, unknown>[]) {
  if (rows.length === 0) return;
  const service = createServiceClient();
  const result = await service.from(table).upsert(rows);
  if (result.error) throw new Error(result.error.message);
}

/** Writes non-ledger catalog and floor changes after the server has authorized the actor. */
export async function persistOperationalSnapshot(db: PosDatabase) {
  await upsert(
    "pos_accounts",
    db.accounts.map((row) => ({
      id: row.id,
      username: row.username,
      display_name: row.displayName,
      role: row.role,
      branch_id: row.branchId,
      therapist_id: row.therapistId,
      active: row.active,
    })),
  );
  await upsert(
    "pos_therapists",
    db.therapists.map((row) => ({
      id: row.id,
      branch_id: row.branchId,
      name: row.name,
      skills: row.skills,
      status: row.status,
      status_reason: row.statusReason,
      room_name: row.roomName,
      next_booking_at: row.nextBookingAt,
      account_id: row.accountId,
      archived: row.archived,
      manual_unavailable: row.manualUnavailable,
      unavailable_until: row.unavailableUntil,
    })),
  );
  await upsert(
    "pos_schedules",
    db.schedules.map((row) => ({
      id: row.id,
      therapist_id: row.therapistId,
      branch_id: row.branchId,
      label: row.label,
      starts_at: row.startsAt,
      ends_at: row.endsAt,
      kind: row.kind,
    })),
  );
  await upsert(
    "pos_rooms",
    db.rooms.map((row) => ({
      id: row.id,
      branch_id: row.branchId,
      name: row.name,
      kind: row.kind,
      status: row.status,
    })),
  );
  await upsert(
    "pos_customers",
    db.customers.map((row) => ({
      id: row.id,
      name: row.name,
      phone: row.phone,
      guest: row.guest,
      sms_consent: row.smsConsent,
    })),
  );
  await upsert(
    "pos_services",
    db.services.map((row) => ({
      id: row.id,
      name: row.name,
      category: row.category,
      duration_minutes: row.durationMinutes,
      duration_label: row.durationLabel,
      price_centavos: row.priceCentavos,
      source: row.source,
      sample: row.sample,
      active: row.active,
      kind: row.kind,
      cleaning_buffer_minutes: row.cleaningBufferMinutes,
    })),
  );
  await upsert(
    "pos_products",
    db.products.map((row) => ({
      id: row.id,
      name: row.name,
      unit: row.unit,
      price_centavos: row.priceCentavos,
      kind: row.kind,
      active: row.active,
    })),
  );
  await upsert(
    "pos_bookings",
    db.bookings.map((row) => ({
      id: row.id,
      branch_id: row.branchId,
      customer_id: row.customerId,
      service_id: row.serviceId,
      therapist_id: row.therapistId,
      room_id: row.roomId,
      starts_at: row.startsAt,
      ends_at: row.endsAt,
      status: row.status,
      needs_reassignment: row.needsReassignment,
    })),
  );
  await upsert(
    "pos_sessions",
    db.sessions.map((row) => ({
      id: row.id,
      branch_id: row.branchId,
      booking_id: row.bookingId,
      customer_id: row.customerId,
      service_id: row.serviceId,
      therapist_id: row.therapistId,
      room_id: row.roomId,
      status: row.status,
      payment_status: row.paymentStatus,
      started_at: row.startedAt,
      ends_at: row.endsAt,
      finished_at: row.finishedAt,
      price_centavos: row.priceCentavos,
      recipe: row.recipe,
      supplies_posted: row.suppliesPosted,
      interrupted: row.interrupted,
    })),
  );
  await upsert(
    "pos_stock",
    db.stock.map((row) => ({
      id: row.id,
      branch_id: row.branchId,
      product_id: row.productId,
      on_hand: row.onHand,
      unit: row.unit,
      threshold: row.threshold,
    })),
  );
  await upsert(
    "pos_stock_movements",
    db.movements.map((row) => ({
      id: row.id,
      branch_id: row.branchId,
      product_id: row.productId,
      quantity: row.quantity,
      unit: row.unit,
      reason: row.reason,
      at: row.at,
      actor_account_id: row.actorAccountId,
      kind: row.kind,
      source_id: row.sourceId,
    })),
  );
  await upsert(
    "pos_shifts",
    db.shifts.map((row) => ({
      id: row.id,
      account_id: row.accountId,
      branch_id: row.branchId,
      label: row.label,
      started_at: row.startedAt,
      status: row.status,
      opening_float_centavos: row.openingFloatCentavos,
      counted_cash_centavos: row.countedCashCentavos,
      closed_at: row.closedAt,
    })),
  );
  await upsert(
    "pos_expenses",
    db.expenses.map((row) => ({
      id: row.id,
      branch_id: row.branchId,
      shift_id: row.shiftId,
      amount_centavos: row.amountCentavos,
      reason: row.reason,
      status: row.status,
      at: row.at,
      actor_account_id: row.actorAccountId,
      approved_by: row.approvedByAccountId,
    })),
  );
  await upsert(
    "pos_attendance",
    db.attendance.map((row) => ({
      id: row.id,
      account_id: row.accountId,
      branch_id: row.branchId,
      kind: row.kind,
      at: row.at,
      approved: row.approved,
    })),
  );
  await upsert(
    "pos_commission_rules",
    db.commissionRules.map((row) => ({
      id: row.id,
      branch_id: row.branchId,
      service_id: row.serviceId,
      rate_bps: row.rateBps,
    })),
  );
  await upsert(
    "pos_commission_adjustments",
    db.commissionAdjustments.map((row) => ({
      id: row.id,
      branch_id: row.branchId,
      therapist_id: row.therapistId,
      amount_centavos: row.amountCentavos,
      reason: row.reason,
      status: row.status,
      at: row.at,
      actor_account_id: row.actorAccountId,
      approved_by: row.approvedByAccountId,
    })),
  );
  await upsert(
    "pos_sms_templates",
    db.smsTemplates.map((row) => ({ id: row.id, name: row.name, body: row.body })),
  );
  await upsert(
    "pos_sms_queue",
    db.smsQueue.map((row) => ({
      id: row.id,
      branch_id: row.branchId,
      customer_id: row.customerId,
      template_id: row.templateId,
      body: row.body,
      consent: row.consent,
      status: "preview",
      at: row.at,
    })),
  );
  await upsert(
    "pos_queue",
    db.queue.map((row) => ({
      id: row.id,
      branch_id: row.branchId,
      customer_id: row.customerId,
      estimated_wait_minutes: row.estimatedWaitMinutes,
      created_at: row.createdAt,
      service_id: row.serviceId,
      status: "waiting",
    })),
  );
  await upsert(
    "pos_clearances",
    db.clearances.map((row) => ({
      id: row.id,
      branch_id: row.branchId,
      product_id: row.productId,
      session_id: row.sessionId,
      actual_quantity: row.actualQuantity,
      note: row.note,
      at: row.at,
      actor_account_id: row.actorAccountId,
      used: row.used,
    })),
  );
  await upsert(
    "pos_audit_events",
    db.activity.map((row) => ({
      id: row.id,
      branch_id: row.branchId,
      at: row.at,
      actor_account_id: row.actorAccountId,
      action: row.action,
      detail: row.detail,
    })),
  );

  const service = createServiceClient();
  for (const serviceItem of db.services) {
    await service.from("pos_service_branches").delete().eq("service_id", serviceItem.id);
    if (serviceItem.branchCodes.length > 0) {
      const links = serviceItem.branchCodes
        .map((code) => db.branches.find((branch) => branch.code === code))
        .filter((branch): branch is NonNullable<typeof branch> => Boolean(branch))
        .map((branch) => ({ service_id: serviceItem.id, branch_id: branch.id }));
      if (links.length > 0) {
        const inserted = await service.from("pos_service_branches").insert(links);
        if (inserted.error) throw new Error(inserted.error.message);
      }
    }
    await service.from("pos_recipes").delete().eq("service_id", serviceItem.id);
    if (serviceItem.recipe.length > 0) {
      const recipes = serviceItem.recipe.map((line) => ({
        service_id: serviceItem.id,
        product_id: line.productId,
        quantity: line.quantity,
      }));
      const inserted = await service.from("pos_recipes").insert(recipes);
      if (inserted.error) throw new Error(inserted.error.message);
    }
  }
}
