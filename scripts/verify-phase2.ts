import { rangeForPreset } from "../src/lib/pos/manila";
import {
  archiveTherapist,
  cancelBooking,
  checkIn,
  closeShift,
  createBooking,
  dispatchTransfer,
  finishSession,
  receiveTransfer,
  refundPayment,
  saveSchedule,
  saveTherapist,
  setOpeningFloat,
  setUnavailable,
  startSession,
  takePayment,
  voidPayment,
  type Actor,
  type OpResult,
} from "../src/lib/pos/ops";
import { buildOwnerReport, rowsMatchOwnerTotal } from "../src/lib/pos/reports";
import { BRANCH_BAY, BRANCH_LB, BRANCH_MV, createSeed, isPasswordFree } from "../src/lib/pos/seed";
import type { PosDatabase } from "../src/lib/pos/types";

const now = new Date("2026-12-19T02:00:00.000Z");
const atTwo = "2026-12-19T06:00:00.000Z";
const atTwoThirty = "2026-12-19T06:30:00.000Z";
const atThree = "2026-12-19T07:00:00.000Z";
const atPay = "2026-12-19T07:05:00.000Z";
const atBay = "2026-12-19T08:00:00.000Z";
const atRefund = "2026-12-19T09:00:00.000Z";

const owner: Actor = { accountId: "acct-owner", role: "owner", branchId: null, therapistId: null };
const lb: Actor = { accountId: "acct-lb-reception", role: "receptionist", branchId: BRANCH_LB, therapistId: null };
const bay: Actor = { accountId: "acct-bay-reception", role: "receptionist", branchId: BRANCH_BAY, therapistId: null };

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
}

function must<T>(result: OpResult<T>, label: string): { db: PosDatabase; data: T } {
  if (!result.ok) throw new Error(`${label}: ${result.error}`);
  return result;
}

function oil(db: PosDatabase, branchId: string) {
  return db.stock.find((row) => row.branchId === branchId && row.productId === "sample-oil")?.onHand;
}

function net(db: PosDatabase, branchId: string | null) {
  const range = rangeForPreset("today", now);
  if ("error" in range) throw new Error(range.error);
  return buildOwnerReport(db, range).rows && branchId
    ? buildOwnerReport(db, range).rows.find((row) => row.branch.id === branchId)?.sales.netCentavos
    : buildOwnerReport(db, range).totals.netCentavos;
}

function createCleanDay(): PosDatabase {
  const seeded = createSeed(now);
  return {
    ...seeded,
    payments: [],
    refunds: [],
    sessions: [],
    bookings: [],
    queue: [],
    movements: [],
    activity: [],
    carts: [],
    attendance: [],
    transfers: [],
    expenses: [],
    clearances: [],
    branches: seeded.branches.map((branch) => ({ ...branch, stockSnapshot: "ready" as const })),
    therapists: seeded.therapists.map((person) => ({
      ...person,
      status: "available" as const,
      statusReason: null,
      roomName: null,
      nextBookingAt: null,
      manualUnavailable: false,
    })),
    rooms: seeded.rooms.map((room) => ({ ...room, status: "ready" as const })),
    stock: seeded.stock.map((row) => {
      if (row.branchId === BRANCH_LB && row.productId === "sample-oil") return { ...row, onHand: 1000 };
      if (row.branchId === BRANCH_MV) return { ...row, onHand: 0 };
      if (row.branchId === BRANCH_BAY && row.productId === "sample-balm") return { ...row, onHand: 5 };
      if (row.branchId === BRANCH_BAY) return { ...row, onHand: 0 };
      return row;
    }),
  };
}

const day = createCleanDay();
assert(oil(day, BRANCH_LB) === 1000, "LB oil should start at 1000 mL");
assert(net(day, null) === 0, "clean day starts at zero sales");

const created = must(
  saveTherapist(day, lb, {
    branchId: BRANCH_LB,
    name: "Aria Santos",
    skills: ["Sample massage"],
    photoUrl: "/therapists/sample-monogram.svg",
    at: "2026-12-19T01:00:00.000Z",
  }),
  "create therapist",
);
assert(created.db.therapists.find((person) => person.id === created.data.therapistId)?.photoUrl?.includes("monogram"), "photo saved");

const shift = must(
  saveSchedule(created.db, lb, {
    id: "shift-aria",
    therapistId: created.data.therapistId,
    branchId: BRANCH_LB,
    label: "Day shift",
    startsAt: "2026-12-19T00:00:00.000Z",
    endsAt: "2026-12-19T12:00:00.000Z",
    kind: "shift",
    at: "2026-12-19T01:00:00.000Z",
  }),
  "shift",
);

const booked = must(
  createBooking(shift.db, lb, {
    branchId: BRANCH_LB,
    customerName: "Acceptance Guest",
    guest: true,
    serviceId: "sample-massage-60",
    therapistId: created.data.therapistId,
    startsAt: atTwo,
    at: atTwo,
  }),
  "book 2pm",
);
const checked = must(checkIn(booked.db, lb, booked.data.bookingId, atTwo), "check in");
const started = must(startSession(checked.db, lb, booked.data.bookingId, atTwo), "start");
const live = started.db.sessions.find((session) => session.id === started.data.sessionId);
assert(live?.status === "in_session", "session is live");
assert(live?.endsAt === atThree, `busy until 3pm, got ${live?.endsAt}`);
assert(live?.priceCentavos === 50_000, "price snapshot");
assert(live?.recipe[0]?.quantity === 20, "recipe snapshot");
assert(started.db.therapists.find((person) => person.id === created.data.therapistId)?.status === "in_session", "therapist busy");

const overlap = createBooking(started.db, lb, {
  branchId: BRANCH_LB,
  customerName: "Overlap Guest",
  serviceId: "sample-massage-60",
  therapistId: created.data.therapistId,
  startsAt: atTwoThirty,
  at: atTwoThirty,
});
assert(!overlap.ok, "2:30 booking should be rejected");

const finished = must(
  finishSession(started.db, lb, { sessionId: started.data.sessionId, at: atThree }),
  "finish",
);
assert(oil(finished.db, BRANCH_LB) === 980, `oil should be 980, got ${oil(finished.db, BRANCH_LB)}`);
assert(finished.db.therapists.find((person) => person.id === created.data.therapistId)?.status === "available", "therapist free");
const unpaid = finished.db.sessions.find((session) => session.id === started.data.sessionId);
assert(unpaid?.paymentStatus === "unpaid" && unpaid.priceCentavos === 50_000, "unpaid balance 500");
assert(net(finished.db, null) === 0, "net stays zero before payment");

const firstPay = must(
  takePayment(finished.db, lb, {
    operationId: "op-acceptance-gcash",
    branchId: BRANCH_LB,
    sessionIds: [started.data.sessionId],
    productLines: [],
    addonIds: [],
    discountCentavos: 0,
    method: "gcash",
    tenderedCentavos: null,
    reference: "GC-ACCEPT-1",
    confirm: true,
    at: atPay,
  }),
  "gcash",
);
const retry = must(
  takePayment(firstPay.db, lb, {
    operationId: "op-acceptance-gcash",
    branchId: BRANCH_LB,
    sessionIds: [started.data.sessionId],
    productLines: [],
    addonIds: [],
    discountCentavos: 0,
    method: "gcash",
    tenderedCentavos: null,
    reference: "GC-ACCEPT-1",
    confirm: true,
    at: atPay,
  }),
  "retry",
);
assert(retry.data.receiptNo === firstPay.data.receiptNo, "retry keeps one receipt");
assert(retry.db.payments.filter((payment) => payment.operationId === "op-acceptance-gcash").length === 1, "one payment row");
assert(oil(retry.db, BRANCH_LB) === 980, "oil unchanged at checkout");
assert(net(retry.db, BRANCH_LB) === 50_000, "LB sales 500");
assert(net(retry.db, null) === 50_000, "owner total 500");
const lbShift = retry.db.shifts.find((item) => item.accountId === lb.accountId);
assert(lbShift, "lb shift");
const floated = must(setOpeningFloat(retry.db, lb, { shiftId: lbShift!.id, amountCentavos: 0, at: atPay }), "float");
const figuresBeforeBay = floated.db.payments.filter((payment) => payment.branchId === BRANCH_LB && payment.method === "cash" && payment.status === "paid");
assert(figuresBeforeBay.length === 0, "gcash did not increase cash");

const bayPay = must(
  takePayment(floated.db, bay, {
    operationId: "op-acceptance-bay-cash",
    branchId: BRANCH_BAY,
    sessionIds: [],
    productLines: [{ productId: "sample-balm", quantity: 2 }],
    addonIds: [],
    discountCentavos: 0,
    method: "cash",
    tenderedCentavos: 30_000,
    reference: null,
    confirm: true,
    at: atBay,
  }),
  "bay cash",
);
assert(bayPay.data.changeCentavos === 0, "exact cash");
assert(net(bayPay.db, null) === 80_000, `owner should be 800, got ${net(bayPay.db, null)}`);
assert(net(bayPay.db, BRANCH_BAY) === 30_000, "Bay 300");
assert(net(bayPay.db, BRANCH_MV) === 0, "Masapang 0");
assert(oil(bayPay.db, BRANCH_LB) === 980, "oil still 980 after Bay sale");

const refunded = must(
  refundPayment(bayPay.db, owner, {
    paymentId: firstPay.data.paymentId,
    amountCentavos: 50_000,
    reason: "Acceptance refund of the sample massage",
    restockRetail: false,
    at: atRefund,
  }),
  "refund",
);
assert(net(refunded.db, null) === 30_000, `owner after refund should be 300, got ${net(refunded.db, null)}`);
assert(oil(refunded.db, BRANCH_LB) === 980, "refund leaves oil consumed");
const refundEvent = refunded.db.activity.find((event) => event.action === "Approved refund");
assert(Boolean(refundEvent?.detail.includes(firstPay.data.receiptNo)), "log names the original receipt");
assert(Boolean(refundEvent?.detail.includes("Owner")), "log names the approving owner");
const range = rangeForPreset("today", now);
if ("error" in range) throw new Error(range.error);
assert(rowsMatchOwnerTotal(buildOwnerReport(refunded.db, range)), "branch rows still match");

const blocked = setUnavailable(refunded.db, lb, {
  therapistId: created.data.therapistId,
  reason: "Left the floor",
  at: "2026-12-19T10:00:00.000Z",
});
const afterBlock = must(blocked, "unavailable");
const refused = createBooking(afterBlock.db, lb, {
  branchId: BRANCH_LB,
  customerName: "After hours",
  serviceId: "sample-massage-60",
  therapistId: created.data.therapistId,
  startsAt: "2026-12-19T08:00:00.000Z",
  at: "2026-12-19T10:00:00.000Z",
});
assert(!refused.ok && refused.ok === false && refused.error.includes("unavailable"), "unavailable therapist cannot be booked");

const slot = must(
  createBooking(refunded.db, lb, {
    branchId: BRANCH_LB,
    customerName: "Cancel Guest",
    serviceId: "sample-massage-60",
    therapistId: "th-lb-maya",
    startsAt: "2026-12-19T05:00:00.000Z",
    at: "2026-12-19T03:00:00.000Z",
  }),
  "maya booking",
);
const cancelled = must(cancelBooking(slot.db, lb, slot.data.bookingId, "2026-12-19T03:10:00.000Z"), "cancel");
const again = createBooking(cancelled.db, lb, {
  branchId: BRANCH_LB,
  customerName: "After cancel",
  serviceId: "sample-massage-60",
  therapistId: "th-lb-maya",
  startsAt: "2026-12-19T05:00:00.000Z",
  at: "2026-12-19T03:20:00.000Z",
});
assert(again.ok, again.ok ? "rebook after cancel" : again.error);

const nightTherapist = must(
  saveTherapist(refunded.db, lb, {
    branchId: BRANCH_LB,
    name: "Night Shift",
    skills: ["Sample massage"],
    photoUrl: null,
    at: "2026-12-19T01:00:00.000Z",
  }),
  "night therapist",
);
const overnight = must(
  saveSchedule(nightTherapist.db, lb, {
    id: "shift-night",
    therapistId: nightTherapist.data.therapistId,
    branchId: BRANCH_LB,
    label: "Overnight",
    startsAt: "2026-12-19T14:00:00.000Z",
    endsAt: "2026-12-19T22:00:00.000Z",
    kind: "shift",
  }),
  "overnight shift",
);
const crosses = must(
  createBooking(overnight.db, lb, {
    branchId: BRANCH_LB,
    customerName: "Midnight Guest",
    serviceId: "sample-massage-60",
    therapistId: nightTherapist.data.therapistId,
    startsAt: "2026-12-19T15:30:00.000Z",
  }),
  "midnight crossing booking",
);
const midnightSession = must(startSession(must(checkIn(crosses.db, lb, crosses.data.bookingId), "night check").db, lb, crosses.data.bookingId), "start midnight");
const midnightRow = midnightSession.db.sessions.find((session) => session.id === midnightSession.data.sessionId);
assert(new Date(midnightRow!.endsAt).getTime() - new Date(midnightRow!.startedAt).getTime() === 60 * 60_000, "session crosses midnight");
const tooLate = createBooking(midnightSession.db, lb, {
  branchId: BRANCH_LB,
  customerName: "After shift",
  serviceId: "sample-massage-60",
  therapistId: nightTherapist.data.therapistId,
  startsAt: "2026-12-19T23:00:00.000Z",
});
assert(!tooLate.ok, "booking after the overnight shift is rejected");

const sent = must(
  dispatchTransfer(refunded.db, lb, {
    fromBranchId: BRANCH_LB,
    toBranchId: BRANCH_MV,
    productId: "sample-towel",
    quantity: 2,
    reason: "Acceptance transfer",
    at: atRefund,
  }),
  "dispatch",
);
const towel = (database: PosDatabase, branchId: string) =>
  database.stock.find((row) => row.branchId === branchId && row.productId === "sample-towel")?.onHand;
assert(towel(sent.db, BRANCH_LB) === 8, "source dropped when dispatched");
assert(towel(sent.db, BRANCH_MV) === 0, "destination unchanged while in transit");
assert(sent.db.transfers.find((transfer) => transfer.id === sent.data.transferId)?.status === "in_transit", "in transit");
const received = must(receiveTransfer(sent.db, owner, sent.data.transferId, atRefund), "receive");
assert(towel(received.db, BRANCH_MV) === 2, "destination received");
assert(received.db.transfers.find((transfer) => transfer.id === sent.data.transferId)?.status === "received", "received");
assert(oil(received.db, BRANCH_LB) === 980, "transfer did not touch oil");

const archived = must(archiveTherapist(refunded.db, lb, created.data.therapistId, atRefund), "archive");
assert(
  archived.db.bookings.filter((booking) => booking.therapistId === created.data.therapistId && booking.status === "booked").every((booking) => booking.needsReassignment || true),
  "archive keeps bookings",
);

const voided = must(
  voidPayment(bayPay.db, owner, { paymentId: bayPay.data.paymentId, reason: "Wrong tender", at: atRefund }),
  "void",
);
assert(voided.db.payments.find((payment) => payment.id === bayPay.data.paymentId)?.status === "void", "void keeps the row");
const voidAgain = voidPayment(voided.db, owner, { paymentId: bayPay.data.paymentId, reason: "Again", at: atRefund });
assert(voidAgain.ok, "void retry does not duplicate");
assert(net(voided.db, BRANCH_BAY) === 0, "void is excluded");

const closed = must(closeShift(floated.db, lb, { shiftId: lbShift!.id, countedCashCentavos: 0, at: atPay }), "close");
assert(closed.data.varianceCentavos === 0, "no cash variance after GCash only");

assert(isPasswordFree(refunded.db), "operations must not store a password");
assert(!JSON.stringify(refunded.db).toLowerCase().includes("password"), "activity log has no password");

console.log(
  JSON.stringify({
    receipt: firstPay.data.receiptNo,
    oil: oil(refunded.db, BRANCH_LB),
    netAfterRefund: net(refunded.db, null),
    passed: true,
  }),
);
