import type {
  Account,
  Booking,
  Branch,
  Customer,
  Payment,
  PosDatabase,
  ProductItem,
  ServiceItem,
  Session,
  StockMovement,
  Therapist,
} from "@/lib/pos/types";

type Row = Record<string, unknown>;

function text(row: Row, key: string): string {
  return String(row[key] ?? "");
}

function textOrNull(row: Row, key: string): string | null {
  const value = row[key];
  return value === null || value === undefined ? null : String(value);
}

function num(row: Row, key: string): number {
  return Number(row[key] ?? 0);
}

function numOrNull(row: Row, key: string): number | null {
  const value = row[key];
  return value === null || value === undefined ? null : Number(value);
}

function bool(row: Row, key: string): boolean {
  return Boolean(row[key]);
}

export function emptyLiveDatabase(now = new Date()): PosDatabase {
  const stamp = now.toISOString();
  return {
    version: 1,
    synthetic: false,
    backend: "supabase",
    seededAt: stamp,
    lastRefreshAt: stamp,
    branches: [],
    accounts: [],
    shifts: [],
    services: [],
    products: [],
    therapists: [],
    schedules: [],
    rooms: [],
    customers: [],
    bookings: [],
    sessions: [],
    payments: [],
    refunds: [],
    stock: [],
    movements: [],
    transfers: [],
    activity: [],
    queue: [],
    carts: [],
    attendance: [],
    expenses: [],
    commissionRules: [],
    commissionAdjustments: [],
    smsTemplates: [],
    smsQueue: [],
    clearances: [],
    settings: { smsProviderConfigured: false },
  };
}

export function mapSnapshot(input: {
  branches: Row[];
  accounts: Row[];
  shifts: Row[];
  services: Row[];
  serviceBranches: Row[];
  recipes: Row[];
  products: Row[];
  therapists: Row[];
  schedules: Row[];
  rooms: Row[];
  customers: Row[];
  bookings: Row[];
  sessions: Row[];
  payments: Row[];
  ticketLines: Row[];
  refunds: Row[];
  stock: Row[];
  movements: Row[];
  transfers: Row[];
  activity: Row[];
  queue: Row[];
  attendance: Row[];
  expenses: Row[];
  commissionRules: Row[];
  commissionAdjustments: Row[];
  smsTemplates: Row[];
  smsQueue: Row[];
  clearances: Row[];
  photoUrls: Record<string, string>;
  now?: Date;
}): PosDatabase {
  const db = emptyLiveDatabase(input.now);
  const branchCode = new Map(input.branches.map((row) => [text(row, "id"), text(row, "code")]));

  db.branches = input.branches.map(
    (row): Branch => ({
      id: text(row, "id"),
      code: text(row, "code") as Branch["code"],
      websiteBranchId: text(row, "website_branch_id"),
      name: text(row, "name"),
      address: text(row, "address"),
      posEnabled: true,
      stockSnapshot: text(row, "stock_snapshot") === "ready" ? "ready" : "unavailable",
    }),
  );

  db.accounts = input.accounts.map(
    (row): Account => ({
      id: text(row, "id"),
      username: text(row, "username"),
      displayName: text(row, "display_name"),
      role: text(row, "role") as Account["role"],
      branchId: textOrNull(row, "branch_id"),
      therapistId: textOrNull(row, "therapist_id"),
      active: bool(row, "active"),
      synthetic: false,
    }),
  );

  db.services = input.services.map((row): ServiceItem => {
    const id = text(row, "id");
    const codes = input.serviceBranches
      .filter((link) => text(link, "service_id") === id)
      .map((link) => branchCode.get(text(link, "branch_id")))
      .filter((code): code is ServiceItem["branchCodes"][number] => code === "LB" || code === "MV" || code === "BAY");
    return {
      id,
      name: text(row, "name"),
      category: text(row, "category"),
      durationMinutes: num(row, "duration_minutes"),
      durationLabel: text(row, "duration_label"),
      priceCentavos: numOrNull(row, "price_centavos"),
      source: text(row, "source") === "website" ? "website" : "sample",
      sample: bool(row, "sample"),
      active: bool(row, "active"),
      kind: text(row, "kind") === "addon" ? "addon" : "service",
      branchCodes: codes,
      recipe: input.recipes
        .filter((recipe) => text(recipe, "service_id") === id)
        .map((recipe) => ({ productId: text(recipe, "product_id"), quantity: num(recipe, "quantity") })),
      cleaningBufferMinutes: num(row, "cleaning_buffer_minutes"),
    };
  });

  db.products = input.products.map(
    (row): ProductItem => ({
      id: text(row, "id"),
      name: text(row, "name"),
      unit: text(row, "unit"),
      priceCentavos: numOrNull(row, "price_centavos"),
      kind: text(row, "kind") === "retail" ? "retail" : "consumable",
      source: "sample",
      sample: true,
      active: bool(row, "active"),
    }),
  );

  db.therapists = input.therapists.map((row): Therapist => {
    const path = textOrNull(row, "photo_path");
    return {
      id: text(row, "id"),
      branchId: text(row, "branch_id"),
      name: text(row, "name"),
      skills: Array.isArray(row.skills) ? row.skills.map(String) : [],
      photoUrl: path ? (input.photoUrls[path] ?? null) : null,
      status: (text(row, "status") || "off_duty") as Therapist["status"],
      statusReason: textOrNull(row, "status_reason"),
      roomName: textOrNull(row, "room_name"),
      nextBookingAt: textOrNull(row, "next_booking_at"),
      accountId: textOrNull(row, "account_id"),
      archived: bool(row, "archived"),
      manualUnavailable: bool(row, "manual_unavailable"),
      unavailableUntil: textOrNull(row, "unavailable_until"),
      synthetic: false,
    };
  });

  db.schedules = input.schedules.map((row) => ({
    id: text(row, "id"),
    therapistId: text(row, "therapist_id"),
    branchId: text(row, "branch_id"),
    label: text(row, "label"),
    startsAt: text(row, "starts_at"),
    endsAt: text(row, "ends_at"),
    kind: text(row, "kind") as "shift" | "break" | "leave",
    synthetic: false,
  }));

  db.rooms = input.rooms.map((row) => ({
    id: text(row, "id"),
    branchId: text(row, "branch_id"),
    name: text(row, "name"),
    kind: text(row, "kind") === "bed" ? "bed" : "room",
    status: text(row, "status") as "ready" | "occupied" | "cleaning",
    synthetic: false,
  }));

  db.customers = input.customers.map(
    (row): Customer => ({
      id: text(row, "id"),
      name: text(row, "name"),
      phone: text(row, "phone"),
      guest: bool(row, "guest"),
      smsConsent: (text(row, "sms_consent") || "unknown") as Customer["smsConsent"],
      synthetic: false,
    }),
  );

  db.bookings = input.bookings.map(
    (row): Booking => ({
      id: text(row, "id"),
      branchId: text(row, "branch_id"),
      customerId: text(row, "customer_id"),
      serviceId: text(row, "service_id"),
      therapistId: text(row, "therapist_id"),
      roomId: textOrNull(row, "room_id"),
      startsAt: text(row, "starts_at"),
      endsAt: text(row, "ends_at"),
      status: text(row, "status") as Booking["status"],
      needsReassignment: bool(row, "needs_reassignment"),
      synthetic: false,
    }),
  );

  db.sessions = input.sessions.map((row): Session => {
    const recipe = Array.isArray(row.recipe) ? row.recipe : [];
    return {
      id: text(row, "id"),
      branchId: text(row, "branch_id"),
      bookingId: textOrNull(row, "booking_id"),
      customerId: text(row, "customer_id"),
      serviceId: text(row, "service_id"),
      therapistId: text(row, "therapist_id"),
      roomId: textOrNull(row, "room_id"),
      status: text(row, "status") === "finished" ? "finished" : "in_session",
      paymentStatus: text(row, "payment_status") === "paid" ? "paid" : "unpaid",
      startedAt: text(row, "started_at"),
      endsAt: text(row, "ends_at"),
      priceCentavos: numOrNull(row, "price_centavos"),
      recipe: recipe.map((line) => {
        const item = line as Row;
        return { productId: text(item, "productId") || text(item, "product_id"), quantity: num(item, "quantity") };
      }),
      suppliesPosted: bool(row, "supplies_posted"),
      finishedAt: textOrNull(row, "finished_at"),
      interrupted: bool(row, "interrupted"),
      synthetic: false,
    };
  });

  db.payments = input.payments.map((row): Payment => {
    const ticketId = text(row, "ticket_id");
    const lines = input.ticketLines.filter((line) => text(line, "ticket_id") === ticketId && text(line, "kind") === "retail");
    return {
      id: text(row, "id"),
      branchId: text(row, "branch_id"),
      receiptNo: text(row, "receipt_no"),
      amountCentavos: num(row, "amount_centavos"),
      discountCentavos: num(row, "discount_centavos"),
      method: text(row, "method") as Payment["method"],
      status: text(row, "status") as Payment["status"],
      paidAt: text(row, "paid_at"),
      serviceLabel: text(row, "service_label"),
      operationId: text(row, "operation_id"),
      reference: textOrNull(row, "reference"),
      tenderedCentavos: numOrNull(row, "tendered_centavos"),
      changeCentavos: numOrNull(row, "change_centavos"),
      sessionIds: Array.isArray(row.session_ids) ? row.session_ids.map(String) : [],
      productLines: lines.map((line) => ({
        productId: text(line, "item_id"),
        quantity: num(line, "quantity"),
        unitPriceCentavos: num(line, "unit_price_centavos"),
      })),
      serviceId: textOrNull(row, "service_id"),
      therapistId: textOrNull(row, "therapist_id"),
      synthetic: false,
      sample: false,
    };
  });

  db.refunds = input.refunds.map((row) => ({
    id: text(row, "id"),
    paymentId: text(row, "payment_id"),
    branchId: text(row, "branch_id"),
    amountCentavos: num(row, "amount_centavos"),
    postedAt: text(row, "posted_at"),
    reason: text(row, "reason"),
    approvedByAccountId: text(row, "approved_by"),
    restockRetail: bool(row, "restock_retail"),
    synthetic: false,
    sample: false,
  }));

  db.stock = input.stock.map((row) => ({
    id: text(row, "id"),
    branchId: text(row, "branch_id"),
    productId: text(row, "product_id"),
    onHand: numOrNull(row, "on_hand"),
    unit: text(row, "unit"),
    threshold: num(row, "threshold"),
    synthetic: false,
    sample: false,
  }));

  db.movements = input.movements.map(
    (row): StockMovement => ({
      id: text(row, "id"),
      branchId: text(row, "branch_id"),
      productId: text(row, "product_id"),
      quantity: num(row, "quantity"),
      unit: text(row, "unit"),
      reason: text(row, "reason"),
      at: text(row, "at"),
      actorAccountId: text(row, "actor_account_id"),
      kind: text(row, "kind") as StockMovement["kind"],
      sourceId: textOrNull(row, "source_id"),
      synthetic: false,
      sample: false,
    }),
  );

  db.transfers = input.transfers.map((row) => ({
    id: text(row, "id"),
    fromBranchId: text(row, "from_branch_id"),
    toBranchId: text(row, "to_branch_id"),
    productId: text(row, "product_id"),
    quantity: num(row, "quantity"),
    status: text(row, "status") as "draft" | "in_transit" | "received",
    unit: text(row, "unit"),
    reason: text(row, "reason"),
    dispatchedAt: textOrNull(row, "dispatched_at"),
    receivedAt: textOrNull(row, "received_at"),
    dispatchedBy: textOrNull(row, "dispatched_by"),
    receivedBy: textOrNull(row, "received_by"),
    synthetic: false,
    sample: false,
  }));

  db.activity = input.activity.map((row) => ({
    id: text(row, "id"),
    branchId: textOrNull(row, "branch_id"),
    at: text(row, "at"),
    actorAccountId: text(row, "actor_account_id"),
    action: text(row, "action"),
    detail: text(row, "detail"),
    synthetic: false,
  }));

  db.queue = input.queue.map((row) => ({
    id: text(row, "id"),
    branchId: text(row, "branch_id"),
    customerId: text(row, "customer_id"),
    estimatedWaitMinutes: num(row, "estimated_wait_minutes"),
    createdAt: text(row, "created_at"),
    serviceId: textOrNull(row, "service_id"),
    status: "waiting",
    synthetic: false,
  }));

  db.attendance = input.attendance.map((row) => ({
    id: text(row, "id"),
    accountId: text(row, "account_id"),
    branchId: textOrNull(row, "branch_id"),
    kind: text(row, "kind") as "in" | "out" | "break_start" | "break_end",
    at: text(row, "at"),
    approved: bool(row, "approved"),
    synthetic: false,
  }));

  db.expenses = input.expenses.map((row) => ({
    id: text(row, "id"),
    branchId: text(row, "branch_id"),
    shiftId: textOrNull(row, "shift_id"),
    amountCentavos: num(row, "amount_centavos"),
    reason: text(row, "reason"),
    status: text(row, "status") as "pending" | "approved" | "rejected",
    at: text(row, "at"),
    actorAccountId: text(row, "actor_account_id"),
    approvedByAccountId: textOrNull(row, "approved_by"),
    synthetic: false,
    sample: false,
  }));

  db.commissionRules = input.commissionRules.map((row) => ({
    id: text(row, "id"),
    branchId: textOrNull(row, "branch_id"),
    serviceId: textOrNull(row, "service_id"),
    rateBps: numOrNull(row, "rate_bps"),
    synthetic: false,
  }));

  db.commissionAdjustments = input.commissionAdjustments.map((row) => ({
    id: text(row, "id"),
    branchId: text(row, "branch_id"),
    therapistId: text(row, "therapist_id"),
    amountCentavos: num(row, "amount_centavos"),
    reason: text(row, "reason"),
    status: text(row, "status") === "approved" ? "approved" : "pending",
    at: text(row, "at"),
    actorAccountId: text(row, "actor_account_id"),
    approvedByAccountId: textOrNull(row, "approved_by"),
    synthetic: false,
  }));

  db.smsTemplates = input.smsTemplates.map((row) => ({
    id: text(row, "id"),
    name: text(row, "name"),
    body: text(row, "body"),
    synthetic: false,
  }));

  db.smsQueue = input.smsQueue.map((row) => ({
    id: text(row, "id"),
    branchId: text(row, "branch_id"),
    customerId: text(row, "customer_id"),
    templateId: text(row, "template_id"),
    body: text(row, "body"),
    consent: (text(row, "consent") || "unknown") as "unknown" | "granted" | "denied",
    status: "preview",
    at: text(row, "at"),
    synthetic: false,
  }));

  db.clearances = input.clearances.map((row) => ({
    id: text(row, "id"),
    branchId: text(row, "branch_id"),
    productId: text(row, "product_id"),
    sessionId: textOrNull(row, "session_id"),
    actualQuantity: num(row, "actual_quantity"),
    note: text(row, "note"),
    at: text(row, "at"),
    actorAccountId: text(row, "actor_account_id"),
    used: bool(row, "used"),
    synthetic: false,
  }));

  db.shifts = input.shifts.map((row) => ({
    id: text(row, "id"),
    accountId: text(row, "account_id"),
    branchId: textOrNull(row, "branch_id"),
    label: text(row, "label"),
    startedAt: text(row, "started_at"),
    status: text(row, "status") === "closed" ? "closed" : "open",
    openingFloatCentavos: num(row, "opening_float_centavos"),
    countedCashCentavos: numOrNull(row, "counted_cash_centavos"),
    closedAt: textOrNull(row, "closed_at"),
    synthetic: false,
  }));

  return db;
}
