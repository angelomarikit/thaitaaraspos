import { SAMPLE_SERVICES, WEBSITE_SERVICES } from "@/lib/pos/catalog";
import { minutesFromMidnight } from "@/lib/pos/manila";
import type {
  Account,
  Booking,
  ActivityEvent,
  AttendanceMark,
  Branch,
  CartLine,
  Customer,
  DemoOverlay,
  Payment,
  PosDatabase,
  ProductItem,
  QueueEntry,
  Refund,
  Room,
  Schedule,
  Session,
  Shift,
  StockItem,
  StockMovement,
  Therapist,
  Transfer,
} from "@/lib/pos/types";

export const BRANCH_LB = "branch-los-banos";
export const BRANCH_MV = "branch-masapang";
export const BRANCH_BAY = "branch-bay";

/** Today's sample net sales, in centavos, after discounts and excluding voids. */
export const EXPECTED_TODAY_NET = {
  LB: 230_000,
  MV: 0,
  BAY: 70_000,
} as const;

export const EXPECTED_YESTERDAY_NET = {
  LB: 100_000,
  MV: 50_000,
  BAY: 0,
} as const;

const branches: Branch[] = [
  {
    id: BRANCH_LB,
    code: "LB",
    websiteBranchId: "branch-los-banos",
    name: "Los Baños, Laguna",
    address: "Los Baños, Laguna",
    posEnabled: true,
    stockSnapshot: "ready",
  },
  {
    id: BRANCH_MV,
    code: "MV",
    websiteBranchId: "branch-masapang",
    name: "Masapang, Victoria, Laguna",
    address: "Masapang, Victoria, Laguna",
    posEnabled: true,
    stockSnapshot: "ready",
  },
  {
    id: BRANCH_BAY,
    code: "BAY",
    websiteBranchId: "branch-bay",
    name: "Bay, Laguna",
    address:
      "2nd Floor, JED Building, National Highway, Sto. Domingo, Bay, Laguna — in front of Lola's Cafe",
    posEnabled: true,
    stockSnapshot: "unavailable",
  },
];

const accounts: Account[] = [
  {
    id: "acct-owner",
    username: "owner",
    displayName: "Owner",
    role: "owner",
    branchId: null,
    therapistId: null,
    active: true,
    synthetic: true,
  },
  {
    id: "acct-lb-reception",
    username: "lb.reception01",
    displayName: "LB Reception",
    role: "receptionist",
    branchId: BRANCH_LB,
    therapistId: null,
    active: true,
    synthetic: true,
  },
  {
    id: "acct-mv-reception",
    username: "mv.reception01",
    displayName: "MV Reception",
    role: "receptionist",
    branchId: BRANCH_MV,
    therapistId: null,
    active: true,
    synthetic: true,
  },
  {
    id: "acct-bay-reception",
    username: "bay.reception01",
    displayName: "Bay Reception",
    role: "receptionist",
    branchId: BRANCH_BAY,
    therapistId: null,
    active: true,
    synthetic: true,
  },
  {
    id: "acct-lb-staff",
    username: "lb.staff01",
    displayName: "Maya Santos",
    role: "staff",
    branchId: BRANCH_LB,
    therapistId: "th-lb-maya",
    active: true,
    synthetic: true,
  },
  {
    id: "acct-lb-inactive",
    username: "lb.reception02",
    displayName: "LB Reception (inactive)",
    role: "receptionist",
    branchId: BRANCH_LB,
    therapistId: null,
    active: false,
    synthetic: true,
  },
];

const products: ProductItem[] = [
  {
    id: "sample-oil",
    name: "Sample massage oil",
    unit: "mL",
    priceCentavos: null,
    kind: "consumable",
    source: "sample",
    sample: true,
    active: true,
  },
  {
    id: "sample-balm",
    name: "Sample retail balm",
    unit: "piece",
    priceCentavos: 15_000,
    kind: "retail",
    source: "sample",
    sample: true,
    active: true,
  },
  {
    id: "sample-towel",
    name: "Sample towel",
    unit: "piece",
    priceCentavos: null,
    kind: "consumable",
    source: "sample",
    sample: true,
    active: true,
  },
];

function therapist(
  partial: Omit<Therapist, "synthetic" | "archived" | "manualUnavailable" | "unavailableUntil"> &
    Partial<Pick<Therapist, "archived" | "manualUnavailable" | "unavailableUntil">>,
): Therapist {
  return {
    archived: false,
    manualUnavailable: false,
    unavailableUntil: null,
    ...partial,
    synthetic: true,
  };
}

function buildTherapists(now: Date): Therapist[] {
  const next = new Date(now.getTime() + 50 * 60_000).toISOString();
  const later = new Date(now.getTime() + 120 * 60_000).toISOString();
  return [
    therapist({
      id: "th-lb-maya",
      branchId: BRANCH_LB,
      name: "Maya Santos",
      skills: ["Traditional Massage", "Foot Spa"],
      photoUrl: "/therapists/sample-monogram.svg",
      status: "available",
      statusReason: null,
      roomName: null,
      nextBookingAt: next,
      accountId: "acct-lb-staff",
      archived: false,
      unavailableUntil: null,
    }),
    therapist({
      id: "th-lb-anna",
      branchId: BRANCH_LB,
      name: "Anna Vega",
      skills: ["Traditional Massage"],
      photoUrl: null,
      status: "reserved",
      statusReason: "Reserved for an upcoming sample booking",
      roomName: "Room 2",
      nextBookingAt: next,
      accountId: null,
    }),
    therapist({
      id: "th-lb-paolo",
      branchId: BRANCH_LB,
      name: "Paolo Reyes",
      skills: ["Traditional Massage", "Hot Stone or Ventosa Therapy"],
      photoUrl: null,
      status: "in_session",
      statusReason: "In a sample session",
      roomName: "Room 1",
      nextBookingAt: null,
      accountId: null,
    }),
    therapist({
      id: "th-lb-liza",
      branchId: BRANCH_LB,
      name: "Liza Cruz",
      skills: ["Additional Services"],
      photoUrl: null,
      status: "on_break",
      statusReason: "Meal break",
      roomName: null,
      nextBookingAt: null,
      accountId: null,
    }),
    therapist({
      id: "th-mv-nina",
      branchId: BRANCH_MV,
      name: "Nina Garcia",
      skills: ["Traditional Massage"],
      photoUrl: null,
      status: "available",
      statusReason: null,
      roomName: null,
      nextBookingAt: null,
      accountId: null,
    }),
    therapist({
      id: "th-mv-omar",
      branchId: BRANCH_MV,
      name: "Omar Santos",
      skills: ["Traditional Massage"],
      photoUrl: null,
      status: "off_duty",
      statusReason: "Off the published shift",
      roomName: null,
      nextBookingAt: null,
      accountId: null,
    }),
    therapist({
      id: "th-bay-carlo",
      branchId: BRANCH_BAY,
      name: "Carlo Diaz",
      skills: ["Traditional Massage"],
      photoUrl: null,
      status: "in_session",
      statusReason: "In a sample session",
      roomName: "Room 1",
      nextBookingAt: null,
      accountId: null,
    }),
    therapist({
      id: "th-bay-ria",
      branchId: BRANCH_BAY,
      name: "Ria Mendoza",
      skills: ["Traditional Massage"],
      photoUrl: null,
      status: "available",
      statusReason: null,
      roomName: null,
      nextBookingAt: later,
      accountId: null,
    }),
    therapist({
      id: "th-bay-irene",
      branchId: BRANCH_BAY,
      name: "Irene Flores",
      skills: ["Traditional Massage"],
      photoUrl: null,
      status: "unavailable",
      statusReason: "Left the floor without a return time",
      roomName: null,
      nextBookingAt: null,
      accountId: null,
    }),
  ];
}

function buildSchedules(now: Date): Schedule[] {
  const start = minutesFromMidnight(now, 0, 8 * 60);
  const end = minutesFromMidnight(now, 0, 20 * 60);
  const breakStart = minutesFromMidnight(now, 0, 12 * 60);
  const breakEnd = minutesFromMidnight(now, 0, 13 * 60);
  return buildTherapists(now).flatMap((person) => [
    {
      id: `shift-${person.id}`,
      therapistId: person.id,
      branchId: person.branchId,
      label: "Sample shift",
      startsAt: start,
      endsAt: end,
      kind: "shift" as const,
      synthetic: true as const,
    },
    {
      id: `break-${person.id}`,
      therapistId: person.id,
      branchId: person.branchId,
      label: "Meal break",
      startsAt: breakStart,
      endsAt: breakEnd,
      kind: "break" as const,
      synthetic: true as const,
    },
  ]);
}

const rooms: Room[] = [
  { id: "room-lb-1", branchId: BRANCH_LB, name: "Room 1", kind: "room", status: "occupied", synthetic: true },
  { id: "room-lb-2", branchId: BRANCH_LB, name: "Room 2", kind: "room", status: "ready", synthetic: true },
  { id: "bed-lb-a", branchId: BRANCH_LB, name: "Bed A", kind: "bed", status: "cleaning", synthetic: true },
  { id: "room-mv-1", branchId: BRANCH_MV, name: "Room 1", kind: "room", status: "ready", synthetic: true },
  { id: "room-bay-1", branchId: BRANCH_BAY, name: "Room 1", kind: "room", status: "occupied", synthetic: true },
  { id: "room-bay-2", branchId: BRANCH_BAY, name: "Room 2", kind: "room", status: "ready", synthetic: true },
];

const customers: Customer[] = [
  { id: "cust-guest", name: "Walk-in guest", phone: "09000000001", guest: true, smsConsent: "unknown", synthetic: true },
  { id: "cust-sample-1", name: "Sample Guest A", phone: "09000000002", guest: false, smsConsent: "granted", synthetic: true },
  { id: "cust-sample-2", name: "Sample Guest B", phone: "09000000003", guest: false, smsConsent: "denied", synthetic: true },
];

function buildBookings(now: Date) {
  const past = new Date(now.getTime() - 20 * 60_000).toISOString();
  const pastEnd = new Date(now.getTime() + 40 * 60_000).toISOString();
  const next = new Date(now.getTime() + 50 * 60_000).toISOString();
  const nextEnd = new Date(now.getTime() + 110 * 60_000).toISOString();
  const later = new Date(now.getTime() + 120 * 60_000).toISOString();
  const laterEnd = new Date(now.getTime() + 180 * 60_000).toISOString();
  return [
    {
      id: "book-lb-current",
      branchId: BRANCH_LB,
      customerId: "cust-guest",
      serviceId: "sample-massage-60",
      therapistId: "th-lb-paolo",
      roomId: "room-lb-1",
      startsAt: past,
      endsAt: pastEnd,
      status: "checked_in",
      synthetic: true,
    },
    {
      id: "book-lb-next",
      branchId: BRANCH_LB,
      customerId: "cust-sample-1",
      serviceId: "svc-signature",
      therapistId: "th-lb-maya",
      roomId: "room-lb-2",
      startsAt: next,
      endsAt: nextEnd,
      status: "booked",
      synthetic: true,
    },
    {
      id: "book-lb-cancel",
      branchId: BRANCH_LB,
      customerId: "cust-sample-2",
      serviceId: "svc-foot-spa",
      therapistId: "th-lb-liza",
      roomId: null,
      startsAt: minutesFromMidnight(now, 0, 40),
      endsAt: minutesFromMidnight(now, 0, 85),
      status: "cancelled",
      synthetic: true,
    },
    {
      id: "book-lb-noshow",
      branchId: BRANCH_LB,
      customerId: "cust-sample-2",
      serviceId: "svc-thai",
      therapistId: "th-lb-maya",
      roomId: null,
      startsAt: minutesFromMidnight(now, 0, 50),
      endsAt: minutesFromMidnight(now, 0, 110),
      status: "no_show",
      synthetic: true,
    },
    {
      id: "book-bay-next",
      branchId: BRANCH_BAY,
      customerId: "cust-sample-1",
      serviceId: "svc-swedish",
      therapistId: "th-bay-ria",
      roomId: "room-bay-2",
      startsAt: later,
      endsAt: laterEnd,
      status: "booked",
      synthetic: true,
    },
  ];
}

function buildSessions(now: Date) {
  return [
    {
      id: "session-lb-live",
      branchId: BRANCH_LB,
      bookingId: "book-lb-current",
      customerId: "cust-guest",
      serviceId: "sample-massage-60",
      therapistId: "th-lb-paolo",
      roomId: "room-lb-1",
      status: "in_session",
      paymentStatus: "unpaid",
      startedAt: new Date(now.getTime() - 20 * 60_000).toISOString(),
      endsAt: new Date(now.getTime() + 40 * 60_000).toISOString(),
      synthetic: true,
    },
    {
      id: "session-lb-unpaid",
      branchId: BRANCH_LB,
      bookingId: null,
      customerId: "cust-sample-2",
      serviceId: "sample-massage-60",
      therapistId: "th-lb-liza",
      roomId: "room-lb-2",
      status: "finished",
      paymentStatus: "unpaid",
      startedAt: minutesFromMidnight(now, 0, 70),
      endsAt: minutesFromMidnight(now, 0, 130),
      synthetic: true,
    },
    {
      id: "session-bay-live",
      branchId: BRANCH_BAY,
      bookingId: null,
      customerId: "cust-guest",
      serviceId: "sample-massage-60",
      therapistId: "th-bay-carlo",
      roomId: "room-bay-1",
      status: "in_session",
      paymentStatus: "unpaid",
      startedAt: new Date(now.getTime() - 15 * 60_000).toISOString(),
      endsAt: new Date(now.getTime() + 45 * 60_000).toISOString(),
      synthetic: true,
    },
  ];
}

function payment(
  partial: Omit<
    Payment,
    | "synthetic"
    | "sample"
    | "operationId"
    | "reference"
    | "tenderedCentavos"
    | "changeCentavos"
    | "sessionIds"
    | "productLines"
    | "serviceId"
    | "therapistId"
  >,
): Payment {
  return {
    operationId: partial.id,
    reference: null,
    tenderedCentavos: null,
    changeCentavos: null,
    sessionIds: [],
    productLines: [],
    serviceId: partial.status === "unpaid" ? null : "sample-massage-60",
    therapistId: null,
    ...partial,
    synthetic: true,
    sample: true,
  };
}

function buildPayments(now: Date): Payment[] {
  return [
    payment({
      id: "pay-lb-1",
      branchId: BRANCH_LB,
      receiptNo: "LB-SAMPLE-1001",
      amountCentavos: 180_000,
      discountCentavos: 20_000,
      method: "cash",
      status: "paid",
      paidAt: minutesFromMidnight(now, 0, 15),
      serviceLabel: "Sample 60-minute massage",
    }),
    payment({
      id: "pay-lb-2",
      branchId: BRANCH_LB,
      receiptNo: "LB-SAMPLE-1002",
      amountCentavos: 50_000,
      discountCentavos: 0,
      method: "gcash",
      status: "paid",
      paidAt: minutesFromMidnight(now, 0, 40),
      serviceLabel: "Sample 60-minute massage",
    }),
    payment({
      id: "pay-lb-void",
      branchId: BRANCH_LB,
      receiptNo: "LB-SAMPLE-1003",
      amountCentavos: 99_000,
      discountCentavos: 0,
      method: "card",
      status: "void",
      paidAt: minutesFromMidnight(now, 0, 55),
      serviceLabel: "Voided sample ticket",
    }),
    payment({
      id: "pay-mv-unpaid",
      branchId: BRANCH_MV,
      receiptNo: "MV-SAMPLE-OPEN",
      amountCentavos: 40_000,
      discountCentavos: 0,
      method: "cash",
      status: "unpaid",
      paidAt: minutesFromMidnight(now, 0, 25),
      serviceLabel: "Unpaid sample ticket",
    }),
    payment({
      id: "pay-bay-1",
      branchId: BRANCH_BAY,
      receiptNo: "BAY-SAMPLE-1001",
      amountCentavos: 70_000,
      discountCentavos: 0,
      method: "maya",
      status: "paid",
      paidAt: minutesFromMidnight(now, 0, 35),
      serviceLabel: "Sample 60-minute massage",
    }),
    payment({
      id: "pay-lb-y",
      branchId: BRANCH_LB,
      receiptNo: "LB-SAMPLE-0901",
      amountCentavos: 120_000,
      discountCentavos: 0,
      method: "cash",
      status: "paid",
      paidAt: minutesFromMidnight(now, -1, 30),
      serviceLabel: "Sample 60-minute massage",
    }),
    payment({
      id: "pay-mv-y",
      branchId: BRANCH_MV,
      receiptNo: "MV-SAMPLE-0901",
      amountCentavos: 50_000,
      discountCentavos: 0,
      method: "gcash",
      status: "paid",
      paidAt: minutesFromMidnight(now, -1, 80),
      serviceLabel: "Sample 60-minute massage",
    }),
  ];
}

function buildRefunds(now: Date): Refund[] {
  return [
    {
      id: "refund-lb-y",
      paymentId: "pay-lb-y",
      branchId: BRANCH_LB,
      amountCentavos: 20_000,
      postedAt: minutesFromMidnight(now, -1, 200),
      reason: "Sample refund posted yesterday",
      approvedByAccountId: "acct-owner",
      restockRetail: false,
      synthetic: true,
      sample: true,
    },
  ];
}

const stock: StockItem[] = [
  { id: "stk-lb-oil", branchId: BRANCH_LB, productId: "sample-oil", onHand: 1000, unit: "mL", threshold: 200, synthetic: true, sample: true },
  { id: "stk-lb-balm", branchId: BRANCH_LB, productId: "sample-balm", onHand: 2, unit: "piece", threshold: 3, synthetic: true, sample: true },
  { id: "stk-lb-towel", branchId: BRANCH_LB, productId: "sample-towel", onHand: 10, unit: "piece", threshold: 4, synthetic: true, sample: true },
  { id: "stk-mv-oil", branchId: BRANCH_MV, productId: "sample-oil", onHand: 1000, unit: "mL", threshold: 200, synthetic: true, sample: true },
  { id: "stk-mv-balm", branchId: BRANCH_MV, productId: "sample-balm", onHand: 8, unit: "piece", threshold: 3, synthetic: true, sample: true },
  { id: "stk-mv-towel", branchId: BRANCH_MV, productId: "sample-towel", onHand: 10, unit: "piece", threshold: 4, synthetic: true, sample: true },
  { id: "stk-bay-oil", branchId: BRANCH_BAY, productId: "sample-oil", onHand: null, unit: "mL", threshold: 200, synthetic: true, sample: true },
  { id: "stk-bay-balm", branchId: BRANCH_BAY, productId: "sample-balm", onHand: null, unit: "piece", threshold: 3, synthetic: true, sample: true },
];

function buildMovements(now: Date): StockMovement[] {
  return [
    {
      id: "mov-lb-1",
      branchId: BRANCH_LB,
      productId: "sample-oil",
      quantity: 1000,
      unit: "mL",
      reason: "Sample opening count",
      at: minutesFromMidnight(now, 0, 5),
      actorAccountId: "acct-owner",
      kind: "count",
      sourceId: null,
      synthetic: true,
      sample: true,
    },
    {
      id: "mov-lb-2",
      branchId: BRANCH_LB,
      productId: "sample-balm",
      quantity: -1,
      unit: "piece",
      reason: "Sample retail sale",
      at: minutesFromMidnight(now, 0, 45),
      actorAccountId: "acct-lb-reception",
      kind: "retail",
      sourceId: "pay-lb-1",
      synthetic: true,
      sample: true,
    },
  ];
}

function buildActivity(now: Date): ActivityEvent[] {
  return [
    {
      id: "act-1",
      branchId: BRANCH_LB,
      at: minutesFromMidnight(now, 0, 10),
      actorAccountId: "acct-lb-reception",
      action: "Opened shift",
      detail: "Sample opening float recorded for Los Baños.",
      synthetic: true,
    },
    {
      id: "act-2",
      branchId: BRANCH_LB,
      at: minutesFromMidnight(now, 0, 16),
      actorAccountId: "acct-lb-reception",
      action: "Recorded sample payment",
      detail: "Receipt LB-SAMPLE-1001. Sample amount only.",
      synthetic: true,
    },
    {
      id: "act-3",
      branchId: null,
      at: minutesFromMidnight(now, 0, 8),
      actorAccountId: "acct-owner",
      action: "Reviewed branches",
      detail: "Owner opened the three enabled POS branches.",
      synthetic: true,
    },
  ];
}

function buildQueue(now: Date) {
  return [
    {
      id: "queue-lb-1",
      branchId: BRANCH_LB,
      customerId: "cust-guest",
      estimatedWaitMinutes: 15,
      createdAt: new Date(now.getTime() - 10 * 60_000).toISOString(),
      synthetic: true,
    },
  ];
}

function buildShifts(now: Date): Shift[] {
  const startedAt = minutesFromMidnight(now, 0, 8 * 60);
  return accounts
    .filter((account) => account.active)
    .map((account) => ({
      id: `shift-${account.id}`,
      accountId: account.id,
      branchId: account.branchId,
      label: account.role === "owner" ? "All branches" : "Open shift",
      startedAt,
      status: "open" as const,
      openingFloatCentavos: 0,
      countedCashCentavos: null,
      closedAt: null,
      synthetic: true as const,
    }));
}

export function emptyOverlay(): DemoOverlay {
  return { version: 1, carts: [], attendance: [], lastRefreshAt: null };
}

export function createSeed(now = new Date(), overlay: DemoOverlay = emptyOverlay()): PosDatabase {
  const seededAt = now.toISOString();
  return {
    version: 1,
    synthetic: true,
    backend: "demo",
    seededAt,
    lastRefreshAt: overlay.lastRefreshAt ?? seededAt,
    branches,
    accounts,
    shifts: buildShifts(now),
    services: [...WEBSITE_SERVICES, ...SAMPLE_SERVICES],
    products,
    therapists: buildTherapists(now),
    schedules: buildSchedules(now),
    rooms,
    customers,
    bookings: buildBookings(now).map((booking) => ({ ...booking, needsReassignment: false as const })) as Booking[],
    sessions: buildSessions(now).map((session) => ({
      ...session,
      priceCentavos: 50_000,
      recipe: [{ productId: "sample-oil", quantity: 20 }],
      suppliesPosted: false as const,
      finishedAt: session.status === "finished" ? session.endsAt : null,
      interrupted: false as const,
    })) as Session[],
    payments: buildPayments(now),
    refunds: buildRefunds(now),
    stock,
    movements: buildMovements(now),
    transfers: [] as Transfer[],
    activity: buildActivity(now),
    queue: buildQueue(now).map((entry) => ({ ...entry, serviceId: null, status: "waiting" as const, synthetic: true as const })) as QueueEntry[],
    carts: overlay.carts,
    attendance: overlay.attendance.map((mark) => ({ ...mark, approved: mark.approved ?? false })),
    expenses: [],
    commissionRules: [],
    commissionAdjustments: [],
    smsTemplates: [
      {
        id: "sms-reminder",
        name: "Appointment reminder",
        body: "Hello {name}, this is a reminder of your visit at Thai Taaras. Reply if you need to move it.",
        synthetic: true as const,
      },
    ],
    smsQueue: [],
    clearances: [],
    settings: { smsProviderConfigured: false as const },
  };
}

export function extractOverlay(db: PosDatabase): DemoOverlay {
  return {
    version: 1,
    carts: db.carts,
    attendance: db.attendance,
    lastRefreshAt: db.lastRefreshAt,
  };
}

export function isPasswordFree(db: PosDatabase): boolean {
  return !/password/i.test(JSON.stringify(db));
}

export type { CartLine, AttendanceMark };
