import { formatManilaTime } from "@/lib/pos/manila";
import type {
  Booking,
  BranchCode,
  CommissionAdjustment,
  CommissionRule,
  Expense,
  Payment,
  PaymentMethod,
  PosDatabase,
  ProductItem,
  RecipeLine,
  Role,
  Schedule,
  ServiceItem,
  Session,
  SmsPreview,
  SmsTemplate,
  StockMovement,
  Therapist,
} from "@/lib/pos/types";

export interface Actor {
  accountId: string;
  role: Role;
  branchId: string | null;
  therapistId: string | null;
}

export interface Alternative {
  therapistId: string;
  name: string;
  freeAt: string | null;
}

export type OpResult<T> = { ok: true; db: PosDatabase; data: T } | { ok: false; error: string; alternatives?: Alternative[] };

let sequence = 0;

export function nextId(prefix: string): string {
  sequence += 1;
  return `${prefix}-${sequence.toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function ok<T>(db: PosDatabase, data: T): OpResult<T> {
  return { ok: true, db, data };
}

function fail<T>(error: string, alternatives?: Alternative[]): OpResult<T> {
  return alternatives ? { ok: false, error, alternatives } : { ok: false, error };
}

function log(db: PosDatabase, actorId: string, branchId: string | null, action: string, detail: string, at: string): PosDatabase {
  return {
    ...db,
    activity: [
      {
        id: nextId("act"),
        branchId,
        at,
        actorAccountId: actorId,
        action,
        detail,
        synthetic: true,
      },
      ...db.activity,
    ],
  };
}

function stamp(at?: string): string {
  return at ?? new Date().toISOString();
}

function branchAllowed(actor: Actor, branchId: string): string | null {
  if (actor.role === "staff") return "Staff accounts cannot change branch records.";
  if (actor.role !== "owner" && actor.branchId !== branchId) return "That branch is outside this account.";
  return null;
}

function ownerOnly(actor: Actor): string | null {
  if (actor.role !== "owner") return "Only the owner can do that.";
  return null;
}

function overlaps(startA: number, endA: number, startB: number, endB: number): boolean {
  return startA < endB && startB < endA;
}

function serviceBufferEnd(db: PosDatabase, serviceId: string, endsAt: string): number {
  const service = db.services.find((item) => item.id === serviceId);
  const buffer = service?.cleaningBufferMinutes ?? 0;
  return new Date(endsAt).getTime() + buffer * 60_000;
}

export function selectionBlock(
  db: PosDatabase,
  input: {
    branchId: string;
    therapistId: string;
    roomId: string | null;
    start: Date;
    end: Date;
    bufferMinutes: number;
    ignoreBookingId?: string;
    ignoreSessionId?: string;
    now?: Date;
  },
): string | null {
  const person = db.therapists.find((item) => item.id === input.therapistId);
  if (!person || person.branchId !== input.branchId) return "That therapist is not on this branch.";
  if (person.archived) return `${person.name} is archived.`;
  const start = input.start.getTime();
  const end = input.end.getTime();
  const blockedEnd = end + input.bufferMinutes * 60_000;
  if (person.manualUnavailable) {
    const until = person.unavailableUntil ? new Date(person.unavailableUntil).getTime() : Number.POSITIVE_INFINITY;
    if (start < until) return `${person.name} is unavailable${person.statusReason ? `: ${person.statusReason}` : ""}.`;
  }
  const shifts = db.schedules.filter((row) => row.therapistId === person.id && row.kind === "shift");
  const covered = shifts.some((row) => new Date(row.startsAt).getTime() <= start && new Date(row.endsAt).getTime() >= end);
  if (!covered) return `${person.name} is off duty then. The time sits outside the shift.`;
  const breaks = db.schedules.filter((row) => row.therapistId === person.id && (row.kind === "break" || row.kind === "leave"));
  for (const row of breaks) {
    if (overlaps(start, end, new Date(row.startsAt).getTime(), new Date(row.endsAt).getTime())) {
      return row.kind === "leave" ? `${person.name} is on leave then.` : `${person.name} is on a break then.`;
    }
  }
  for (const booking of db.bookings) {
    if (booking.id === input.ignoreBookingId || booking.therapistId !== person.id) continue;
    if (booking.status !== "booked" && booking.status !== "checked_in") continue;
    const otherEnd = serviceBufferEnd(db, booking.serviceId, booking.endsAt);
    if (overlaps(start, blockedEnd, new Date(booking.startsAt).getTime(), otherEnd)) {
      return `${person.name} is reserved until ${formatManilaTime(new Date(booking.endsAt))}.`;
    }
  }
  for (const session of db.sessions) {
    if (session.id === input.ignoreSessionId || session.therapistId !== person.id || session.status !== "in_session") continue;
    const otherEnd = serviceBufferEnd(db, session.serviceId, session.endsAt);
    if (overlaps(start, blockedEnd, new Date(session.startedAt).getTime(), otherEnd)) {
      return `${person.name} is in session until ${formatManilaTime(new Date(session.endsAt))}.`;
    }
  }
  if (!input.roomId) return null;
  const room = db.rooms.find((item) => item.id === input.roomId);
  if (!room || room.branchId !== input.branchId) return "That room is not on this branch.";
  const now = (input.now ?? new Date()).getTime();
  if (room.status === "cleaning" && start <= now) return `${room.name} is being cleaned.`;
  for (const booking of db.bookings) {
    if (booking.id === input.ignoreBookingId || booking.roomId !== room.id) continue;
    if (booking.status !== "booked" && booking.status !== "checked_in") continue;
    const otherEnd = serviceBufferEnd(db, booking.serviceId, booking.endsAt);
    if (overlaps(start, blockedEnd, new Date(booking.startsAt).getTime(), otherEnd)) return `${room.name} is already booked then.`;
  }
  for (const session of db.sessions) {
    if (session.id === input.ignoreSessionId || session.roomId !== room.id || session.status !== "in_session") continue;
    const otherEnd = serviceBufferEnd(db, session.serviceId, session.endsAt);
    if (overlaps(start, blockedEnd, new Date(session.startedAt).getTime(), otherEnd)) return `${room.name} is in use until ${formatManilaTime(new Date(session.endsAt))}.`;
  }
  return null;
}

function qualified(person: Therapist, service: ServiceItem): boolean {
  if (person.archived) return false;
  if (service.sample || service.kind === "addon") return true;
  const category = service.category.toLowerCase();
  return person.skills.some((skill) => {
    const value = skill.toLowerCase();
    return value === category || category.includes(value) || value.includes(category);
  });
}

export function earliestFreeAt(db: PosDatabase, therapistId: string, branchId: string, from: Date, durationMinutes: number): string | null {
  const person = db.therapists.find((item) => item.id === therapistId);
  if (!person) return null;
  const step = 15 * 60_000;
  for (let index = 0; index < 48; index += 1) {
    const start = new Date(from.getTime() + index * step);
    const end = new Date(start.getTime() + durationMinutes * 60_000);
    const reason = selectionBlock(db, {
      branchId,
      therapistId,
      roomId: null,
      start,
      end,
      bufferMinutes: 0,
      now: from,
    });
    if (!reason) return start.toISOString();
  }
  return null;
}

function alternativesFor(db: PosDatabase, branchId: string, service: ServiceItem, start: Date, end: Date, exceptId: string): Alternative[] {
  return db.therapists
    .filter((person) => person.branchId === branchId && person.id !== exceptId && qualified(person, service))
    .filter(
      (person) =>
        selectionBlock(db, {
          branchId,
          therapistId: person.id,
          roomId: null,
          start,
          end,
          bufferMinutes: service.cleaningBufferMinutes,
        }) === null,
    )
    .map((person) => ({
      therapistId: person.id,
      name: person.name,
      freeAt: earliestFreeAt(db, person.id, branchId, start, service.durationMinutes),
    }));
}

function offered(service: ServiceItem, code: BranchCode): boolean {
  return service.branchCodes.length === 0 || service.branchCodes.includes(code);
}

function rememberNext(db: PosDatabase, therapistId: string, now: Date): PosDatabase {
  const next = db.bookings
    .filter(
      (booking) =>
        booking.therapistId === therapistId &&
        (booking.status === "booked" || booking.status === "checked_in") &&
        new Date(booking.startsAt).getTime() >= now.getTime(),
    )
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt))[0];
  return {
    ...db,
    therapists: db.therapists.map((person) =>
      person.id === therapistId ? { ...person, nextBookingAt: next?.startsAt ?? null } : person,
    ),
  };
}

function releaseTherapist(db: PosDatabase, therapistId: string, now: Date): PosDatabase {
  const person = db.therapists.find((item) => item.id === therapistId);
  if (!person) return db;
  const live = db.sessions.some((session) => session.therapistId === therapistId && session.status === "in_session");
  let status = person.status;
  let reason = person.statusReason;
  if (live) {
    status = "in_session";
  } else if (person.manualUnavailable && (!person.unavailableUntil || new Date(person.unavailableUntil).getTime() > now.getTime())) {
    status = "unavailable";
  } else if (person.archived) {
    status = "unavailable";
    reason = "Archived";
  } else {
    const onBreak = db.schedules.some(
      (row) =>
        row.therapistId === therapistId &&
        row.kind === "break" &&
        new Date(row.startsAt).getTime() <= now.getTime() &&
        new Date(row.endsAt).getTime() > now.getTime(),
    );
    const onLeave = db.schedules.some(
      (row) =>
        row.therapistId === therapistId &&
        row.kind === "leave" &&
        new Date(row.startsAt).getTime() <= now.getTime() &&
        new Date(row.endsAt).getTime() > now.getTime(),
    );
    const onShift = db.schedules.some(
      (row) =>
        row.therapistId === therapistId &&
        row.kind === "shift" &&
        new Date(row.startsAt).getTime() <= now.getTime() &&
        new Date(row.endsAt).getTime() > now.getTime(),
    );
    if (onLeave) {
      status = "unavailable";
      reason = "On leave";
    } else if (onBreak) {
      status = "on_break";
      reason = "On a scheduled break";
    } else if (!onShift) {
      status = "off_duty";
      reason = "Outside the shift";
    } else {
      status = "available";
      reason = null;
    }
  }
  const nextDb = {
    ...db,
    therapists: db.therapists.map((item) =>
      item.id === therapistId ? { ...item, status, statusReason: reason, roomName: live ? item.roomName : null } : item,
    ),
  };
  return rememberNext(nextDb, therapistId, now);
}

export function createBooking(
  db: PosDatabase,
  actor: Actor,
  input: {
    branchId: string;
    customerId?: string;
    customerName?: string;
    customerPhone?: string;
    guest?: boolean;
    serviceId: string;
    therapistId: string;
    roomId?: string | null;
    startsAt: string;
    waitlist?: boolean;
    at?: string;
  },
): OpResult<{ bookingId: string }> {
  const denied = branchAllowed(actor, input.branchId);
  if (denied) return fail(denied);
  const branch = db.branches.find((item) => item.id === input.branchId);
  const service = db.services.find((item) => item.id === input.serviceId);
  if (!branch || !service || !service.active || service.kind === "addon") return fail("Choose an active service for this branch.");
  if (!offered(service, branch.code)) return fail("That service is not offered at this branch.");
  if (service.durationMinutes <= 0) return fail("This service has no duration.");
  const start = new Date(input.startsAt);
  if (Number.isNaN(start.getTime())) return fail("Enter a valid time.");
  const end = new Date(start.getTime() + service.durationMinutes * 60_000);
  const at = stamp(input.at);
  let customers = db.customers;
  let customerId = input.customerId ?? "";
  if (!customerId) {
    const name = input.customerName?.trim() ?? "";
    if (!name) return fail("Enter the guest name.");
    customerId = nextId("cust");
    customers = [
      ...customers,
      {
        id: customerId,
        name,
        phone: input.customerPhone?.trim() || "No phone",
        guest: input.guest !== false,
        smsConsent: "unknown",
        synthetic: true,
      },
    ];
  } else if (!customers.some((customer) => customer.id === customerId)) {
    return fail("That customer was not found.");
  }
  const booking: Booking = {
    id: nextId("book"),
    branchId: input.branchId,
    customerId,
    serviceId: service.id,
    therapistId: input.therapistId,
    roomId: input.roomId ?? null,
    startsAt: start.toISOString(),
    endsAt: end.toISOString(),
    status: input.waitlist ? "waitlist" : "booked",
    needsReassignment: false,
    synthetic: true,
  };
  if (!input.waitlist) {
    const reason = selectionBlock(db, {
      branchId: input.branchId,
      therapistId: input.therapistId,
      roomId: booking.roomId,
      start,
      end,
      bufferMinutes: service.cleaningBufferMinutes,
      now: new Date(at),
    });
    if (reason) {
      return fail(reason, alternativesFor(db, input.branchId, service, start, end, input.therapistId));
    }
  }
  const queue = input.waitlist
    ? [
        ...db.queue,
        {
          id: nextId("queue"),
          branchId: input.branchId,
          customerId,
          estimatedWaitMinutes: service.durationMinutes,
          createdAt: at,
          serviceId: service.id,
          status: "waiting" as const,
          synthetic: true as const,
        },
      ]
    : db.queue;
  let next = log(
    { ...db, customers, bookings: [...db.bookings, booking], queue },
    actor.accountId,
    input.branchId,
    input.waitlist ? "Added to waitlist" : "Booked",
    `${service.name} for ${customers.find((customer) => customer.id === customerId)?.name ?? "guest"}.`,
    at,
  );
  next = rememberNext(next, input.therapistId, new Date(at));
  return ok(next, { bookingId: booking.id });
}

export function rescheduleBooking(
  db: PosDatabase,
  actor: Actor,
  input: { bookingId: string; startsAt: string; therapistId?: string; roomId?: string | null; at?: string },
): OpResult<{ bookingId: string }> {
  const booking = db.bookings.find((item) => item.id === input.bookingId);
  if (!booking) return fail("That booking was not found.");
  const denied = branchAllowed(actor, booking.branchId);
  if (denied) return fail(denied);
  if (booking.status === "cancelled" || booking.status === "no_show") return fail("That booking is already closed.");
  const service = db.services.find((item) => item.id === booking.serviceId);
  if (!service) return fail("That service was not found.");
  const start = new Date(input.startsAt);
  if (Number.isNaN(start.getTime())) return fail("Enter a valid time.");
  const end = new Date(start.getTime() + service.durationMinutes * 60_000);
  const therapistId = input.therapistId ?? booking.therapistId;
  const roomId = input.roomId === undefined ? booking.roomId : input.roomId;
  if (booking.status !== "waitlist") {
    const reason = selectionBlock(db, {
      branchId: booking.branchId,
      therapistId,
      roomId,
      start,
      end,
      bufferMinutes: service.cleaningBufferMinutes,
      ignoreBookingId: booking.id,
      now: new Date(stamp(input.at)),
    });
    if (reason) return fail(reason, alternativesFor(db, booking.branchId, service, start, end, therapistId));
  }
  const at = stamp(input.at);
  let next: PosDatabase = {
    ...db,
    bookings: db.bookings.map((item) =>
      item.id === booking.id
        ? { ...item, startsAt: start.toISOString(), endsAt: end.toISOString(), therapistId, roomId, needsReassignment: false, status: item.status === "waitlist" ? "booked" : item.status }
        : item,
    ),
  };
  next = log(next, actor.accountId, booking.branchId, "Rescheduled", `${service.name} moved to ${formatManilaTime(start)}.`, at);
  next = rememberNext(next, booking.therapistId, new Date(at));
  next = rememberNext(next, therapistId, new Date(at));
  return ok(next, { bookingId: booking.id });
}

function closeBooking(db: PosDatabase, actor: Actor, bookingId: string, status: "cancelled" | "no_show" | "waitlist", at?: string): OpResult<{ bookingId: string }> {
  const booking = db.bookings.find((item) => item.id === bookingId);
  if (!booking) return fail("That booking was not found.");
  const denied = branchAllowed(actor, booking.branchId);
  if (denied) return fail(denied);
  const when = stamp(at);
  const queue =
    status === "waitlist"
      ? [
          ...db.queue,
          {
            id: nextId("queue"),
            branchId: booking.branchId,
            customerId: booking.customerId,
            estimatedWaitMinutes: 15,
            createdAt: when,
            serviceId: booking.serviceId,
            status: "waiting" as const,
            synthetic: true as const,
          },
        ]
      : db.queue.filter((entry) => entry.customerId !== booking.customerId || entry.serviceId !== booking.serviceId);
  let next: PosDatabase = {
    ...db,
    bookings: db.bookings.map((item) => (item.id === bookingId ? { ...item, status } : item)),
    queue,
  };
  const label = status === "cancelled" ? "Cancelled booking" : status === "no_show" ? "Marked no-show" : "Moved to waitlist";
  next = log(next, actor.accountId, booking.branchId, label, `Booking ${booking.id} no longer holds the time.`, when);
  next = rememberNext(next, booking.therapistId, new Date(when));
  return ok(next, { bookingId });
}

export const cancelBooking = (db: PosDatabase, actor: Actor, bookingId: string, at?: string) => closeBooking(db, actor, bookingId, "cancelled", at);
export const markNoShow = (db: PosDatabase, actor: Actor, bookingId: string, at?: string) => closeBooking(db, actor, bookingId, "no_show", at);
export const moveToWaitlist = (db: PosDatabase, actor: Actor, bookingId: string, at?: string) => closeBooking(db, actor, bookingId, "waitlist", at);

export function checkIn(db: PosDatabase, actor: Actor, bookingId: string, at?: string): OpResult<{ bookingId: string }> {
  const booking = db.bookings.find((item) => item.id === bookingId);
  if (!booking) return fail("That booking was not found.");
  const denied = branchAllowed(actor, booking.branchId);
  if (denied) return fail(denied);
  if (booking.status !== "booked" && booking.status !== "checked_in") return fail("Only an open booking can be checked in.");
  const when = stamp(at);
  const next = log(
    { ...db, bookings: db.bookings.map((item) => (item.id === bookingId ? { ...item, status: "checked_in" } : item)) },
    actor.accountId,
    booking.branchId,
    "Checked in",
    `Booking ${booking.id} is checked in. Payment is still separate.`,
    when,
  );
  return ok(next, { bookingId });
}

function shortage(db: PosDatabase, branchId: string, recipe: RecipeLine[]): string | null {
  for (const line of recipe) {
    const row = db.stock.find((item) => item.branchId === branchId && item.productId === line.productId);
    const product = db.products.find((item) => item.id === line.productId);
    const name = product?.name ?? "supply";
    if (!row || row.onHand === null) return `${name} has no count at this branch. The owner must resolve that before the session starts.`;
    const clearance = db.clearances.find((item) => !item.used && item.branchId === branchId && item.productId === line.productId);
    if (row.onHand < line.quantity && !clearance) {
      return `Short of ${name}: ${row.onHand} ${row.unit} on hand, ${line.quantity} ${row.unit} needed. The owner must record a resolution before starting.`;
    }
  }
  return null;
}

export function startSession(db: PosDatabase, actor: Actor, bookingId: string, at?: string): OpResult<{ sessionId: string }> {
  const booking = db.bookings.find((item) => item.id === bookingId);
  if (!booking) return fail("That booking was not found.");
  if (actor.role === "staff") {
    if (actor.therapistId !== booking.therapistId) return fail("You can start only your own assignment.");
  } else {
    const denied = branchAllowed(actor, booking.branchId);
    if (denied) return fail(denied);
  }
  const existing = db.sessions.find((session) => session.bookingId === booking.id && session.status === "in_session");
  if (existing) return ok(db, { sessionId: existing.id });
  if (booking.status !== "booked" && booking.status !== "checked_in") return fail("That booking cannot be started.");
  const service = db.services.find((item) => item.id === booking.serviceId);
  if (!service) return fail("That service was not found.");
  const when = stamp(at);
  const start = new Date(booking.startsAt);
  const end = new Date(booking.endsAt);
  const reason = selectionBlock(db, {
    branchId: booking.branchId,
    therapistId: booking.therapistId,
    roomId: booking.roomId,
    start,
    end,
    bufferMinutes: service.cleaningBufferMinutes,
    ignoreBookingId: booking.id,
    now: new Date(when),
  });
  if (reason) return fail(reason);
  const short = shortage(db, booking.branchId, service.recipe);
  if (short) return fail(short);
  const session: Session = {
    id: nextId("session"),
    branchId: booking.branchId,
    bookingId: booking.id,
    customerId: booking.customerId,
    serviceId: service.id,
    therapistId: booking.therapistId,
    roomId: booking.roomId,
    status: "in_session",
    paymentStatus: "unpaid",
    startedAt: start.toISOString(),
    endsAt: end.toISOString(),
    priceCentavos: service.priceCentavos,
    recipe: service.recipe.map((line) => ({ ...line })),
    suppliesPosted: false,
    finishedAt: null,
    interrupted: false,
    synthetic: true,
  };
  const roomName = db.rooms.find((room) => room.id === booking.roomId)?.name ?? null;
  let next: PosDatabase = {
    ...db,
    sessions: [...db.sessions, session],
    bookings: db.bookings.map((item) => (item.id === booking.id ? { ...item, status: "checked_in" } : item)),
    therapists: db.therapists.map((person) =>
      person.id === booking.therapistId ? { ...person, status: "in_session", statusReason: "In session", roomName } : person,
    ),
    rooms: db.rooms.map((room) => (room.id === booking.roomId ? { ...room, status: "occupied" } : room)),
  };
  next = log(next, actor.accountId, booking.branchId, "Started session", `${service.name} is in session. Price snapshot ${session.priceCentavos ?? "unpublished"}.`, when);
  return ok(next, { sessionId: session.id });
}

export function extendSession(db: PosDatabase, actor: Actor, sessionId: string, extraMinutes: number, at?: string): OpResult<{ sessionId: string }> {
  const session = db.sessions.find((item) => item.id === sessionId);
  if (!session || session.status !== "in_session") return fail("Only a live session can be extended.");
  const denied = actor.role === "staff" ? (actor.therapistId === session.therapistId ? null : "You can change only your own session.") : branchAllowed(actor, session.branchId);
  if (denied) return fail(denied);
  if (!Number.isInteger(extraMinutes) || extraMinutes <= 0) return fail("Enter how many extra minutes to add.");
  const service = db.services.find((item) => item.id === session.serviceId);
  const end = new Date(new Date(session.endsAt).getTime() + extraMinutes * 60_000);
  const reason = selectionBlock(db, {
    branchId: session.branchId,
    therapistId: session.therapistId,
    roomId: session.roomId,
    start: new Date(session.startedAt),
    end,
    bufferMinutes: service?.cleaningBufferMinutes ?? 0,
    ignoreBookingId: session.bookingId ?? undefined,
    ignoreSessionId: session.id,
    now: new Date(stamp(at)),
  });
  if (reason) return fail(reason);
  const when = stamp(at);
  const next = log(
    {
      ...db,
      sessions: db.sessions.map((item) => (item.id === session.id ? { ...item, endsAt: end.toISOString() } : item)),
      bookings: db.bookings.map((item) => (item.id === session.bookingId ? { ...item, endsAt: end.toISOString() } : item)),
    },
    actor.accountId,
    session.branchId,
    "Extended session",
    `Session now ends at ${formatManilaTime(end)}.`,
    when,
  );
  return ok(next, { sessionId });
}

export function reassignSession(db: PosDatabase, actor: Actor, sessionId: string, therapistId: string, at?: string): OpResult<{ sessionId: string }> {
  const session = db.sessions.find((item) => item.id === sessionId);
  if (!session || session.status !== "in_session") return fail("Only a live session can be reassigned.");
  const denied = branchAllowed(actor, session.branchId);
  if (denied) return fail(denied);
  const service = db.services.find((item) => item.id === session.serviceId);
  const reason = selectionBlock(db, {
    branchId: session.branchId,
    therapistId,
    roomId: session.roomId,
    start: new Date(session.startedAt),
    end: new Date(session.endsAt),
    bufferMinutes: service?.cleaningBufferMinutes ?? 0,
    ignoreBookingId: session.bookingId ?? undefined,
    ignoreSessionId: session.id,
    now: new Date(stamp(at)),
  });
  if (reason) return fail(reason);
  const when = stamp(at);
  const roomName = db.rooms.find((room) => room.id === session.roomId)?.name ?? null;
  let next: PosDatabase = {
    ...db,
    sessions: db.sessions.map((item) => (item.id === session.id ? { ...item, therapistId } : item)),
    bookings: db.bookings.map((item) => (item.id === session.bookingId ? { ...item, therapistId } : item)),
    therapists: db.therapists.map((person) =>
      person.id === therapistId ? { ...person, status: "in_session", statusReason: "In session", roomName } : person,
    ),
  };
  next = releaseTherapist(next, session.therapistId, new Date(when));
  next = log(next, actor.accountId, session.branchId, "Reassigned session", `Session moved to another therapist. The original booking stays on file.`, when);
  return ok(next, { sessionId });
}

function applyUsage(
  db: PosDatabase,
  input: { branchId: string; lines: RecipeLine[]; sourceId: string; actorId: string; at: string; reason: string },
): OpResult<PosDatabase> {
  let next = db;
  for (const line of input.lines) {
    const row = next.stock.find((item) => item.branchId === input.branchId && item.productId === line.productId);
    const product = next.products.find((item) => item.id === line.productId);
    if (!row || row.onHand === null) return fail(`${product?.name ?? "Supply"} has no count.`);
    const clearance = next.clearances.find((item) => !item.used && item.branchId === input.branchId && item.productId === line.productId);
    const quantity = clearance ? clearance.actualQuantity : line.quantity;
    if (row.onHand < quantity) return fail(`Not enough ${product?.name ?? "supply"} to record ${quantity} ${row.unit}.`);
    const movement: StockMovement = {
      id: nextId("mov"),
      branchId: input.branchId,
      productId: line.productId,
      quantity: -quantity,
      unit: row.unit,
      reason: input.reason,
      at: input.at,
      actorAccountId: input.actorId,
      kind: "usage",
      sourceId: input.sourceId,
      synthetic: true,
      sample: true,
    };
    next = {
      ...next,
      stock: next.stock.map((item) => (item.id === row.id ? { ...item, onHand: (item.onHand ?? 0) - quantity } : item)),
      movements: [...next.movements, movement],
      clearances: clearance ? next.clearances.map((item) => (item.id === clearance.id ? { ...item, used: true, sessionId: input.sourceId } : item)) : next.clearances,
    };
  }
  return ok(next, next);
}

export function finishSession(
  db: PosDatabase,
  actor: Actor,
  input: { sessionId: string; interrupted?: boolean; actualUse?: RecipeLine[]; at?: string },
): OpResult<{ sessionId: string }> {
  const session = db.sessions.find((item) => item.id === input.sessionId);
  if (!session || session.status !== "in_session") return fail("Only a live session can be finished.");
  if (actor.role === "staff") {
    if (actor.therapistId !== session.therapistId) return fail("You can finish only your own session.");
  } else {
    const denied = branchAllowed(actor, session.branchId);
    if (denied) return fail(denied);
  }
  if (session.suppliesPosted) return fail("Supplies for this session were already posted.");
  const when = stamp(input.at);
  const lines = input.interrupted ? input.actualUse ?? [] : session.recipe;
  if (input.interrupted && !input.actualUse) return fail("Enter the supplies actually used for an interrupted session.");
  const posted = applyUsage(db, {
    branchId: session.branchId,
    lines,
    sourceId: session.id,
    actorId: actor.accountId,
    at: when,
    reason: input.interrupted ? "Actual use on an interrupted session" : "Service supplies on completion",
  });
  if (!posted.ok) return posted;
  let next = posted.data;
  next = {
    ...next,
    sessions: next.sessions.map((item) =>
      item.id === session.id
        ? {
            ...item,
            status: "finished",
            paymentStatus: "unpaid",
            finishedAt: when,
            suppliesPosted: true,
            interrupted: Boolean(input.interrupted),
            recipe: lines.map((line) => ({ ...line })),
          }
        : item,
    ),
    rooms: next.rooms.map((room) => (room.id === session.roomId ? { ...room, status: "cleaning" } : room)),
  };
  next = releaseTherapist(next, session.therapistId, new Date(when));
  next = log(
    next,
    actor.accountId,
    session.branchId,
    "Finished session",
    "The therapist is free. The service stays unpaid until checkout. Supplies were posted once.",
    when,
  );
  return ok(next, { sessionId: session.id });
}

export function markRoomReady(db: PosDatabase, actor: Actor, roomId: string, at?: string): OpResult<{ roomId: string }> {
  const room = db.rooms.find((item) => item.id === roomId);
  if (!room) return fail("That room was not found.");
  const denied = branchAllowed(actor, room.branchId);
  if (denied) return fail(denied);
  if (room.status !== "cleaning") return fail("Only a room that is being cleaned can be marked ready.");
  const when = stamp(at);
  const next = log(
    { ...db, rooms: db.rooms.map((item) => (item.id === roomId ? { ...item, status: "ready" } : item)) },
    actor.accountId,
    room.branchId,
    "Marked room ready",
    `${room.name} is ready.`,
    when,
  );
  return ok(next, { roomId });
}

export function saveTherapist(
  db: PosDatabase,
  actor: Actor,
  input: {
    id?: string;
    branchId: string;
    name: string;
    skills: string[];
    photoUrl: string | null;
    at?: string;
  },
): OpResult<{ therapistId: string }> {
  const denied = branchAllowed(actor, input.branchId);
  if (denied) return fail(denied);
  const name = input.name.trim();
  if (!name) return fail("Enter the therapist name.");
  const skills = input.skills.map((skill) => skill.trim()).filter(Boolean);
  if (skills.length === 0) return fail("Enter at least one skill.");
  const when = stamp(input.at);
  const existing = input.id ? db.therapists.find((person) => person.id === input.id) : undefined;
  if (input.id && !existing) return fail("That therapist was not found.");
  if (existing && existing.branchId !== input.branchId) return fail("A therapist stays on the original branch.");
  const therapistId = existing?.id ?? nextId("th");
  const person: Therapist = {
    id: therapistId,
    branchId: input.branchId,
    name,
    skills,
    photoUrl: input.photoUrl,
    status: existing?.status ?? "off_duty",
    statusReason: existing?.statusReason ?? null,
    roomName: existing?.roomName ?? null,
    nextBookingAt: existing?.nextBookingAt ?? null,
    accountId: existing?.accountId ?? null,
    archived: existing?.archived ?? false,
    manualUnavailable: existing?.manualUnavailable ?? false,
    unavailableUntil: existing?.unavailableUntil ?? null,
    synthetic: true,
  };
  const next = log(
    {
      ...db,
      therapists: existing ? db.therapists.map((item) => (item.id === therapistId ? person : item)) : [...db.therapists, person],
    },
    actor.accountId,
    input.branchId,
    existing ? "Updated therapist" : "Added therapist",
    `${name} profile saved. Bookings already on the book were kept.`,
    when,
  );
  return ok(next, { therapistId });
}

export function archiveTherapist(db: PosDatabase, actor: Actor, therapistId: string, at?: string): OpResult<{ therapistId: string }> {
  const person = db.therapists.find((item) => item.id === therapistId);
  if (!person) return fail("That therapist was not found.");
  const denied = branchAllowed(actor, person.branchId);
  if (denied) return fail(denied);
  const when = stamp(at);
  let next: PosDatabase = {
    ...db,
    therapists: db.therapists.map((item) =>
      item.id === therapistId ? { ...item, archived: true, status: "unavailable", statusReason: "Archived" } : item,
    ),
    bookings: db.bookings.map((booking) =>
      booking.therapistId === therapistId && (booking.status === "booked" || booking.status === "checked_in" || booking.status === "waitlist")
        ? { ...booking, needsReassignment: true }
        : booking,
    ),
  };
  next = log(next, actor.accountId, person.branchId, "Archived therapist", `${person.name} is archived. Existing bookings stay and are flagged for reassignment.`, when);
  return ok(next, { therapistId });
}

export function setUnavailable(
  db: PosDatabase,
  actor: Actor,
  input: { therapistId: string; reason: string; until?: string | null; at?: string },
): OpResult<{ therapistId: string }> {
  const person = db.therapists.find((item) => item.id === input.therapistId);
  if (!person) return fail("That therapist was not found.");
  const denied = branchAllowed(actor, person.branchId);
  if (denied) return fail(denied);
  const reason = input.reason.trim();
  if (!reason) return fail("Enter why this therapist cannot be booked.");
  const when = stamp(input.at);
  let next: PosDatabase = {
    ...db,
    therapists: db.therapists.map((item) =>
      item.id === person.id
        ? {
            ...item,
            manualUnavailable: true,
            unavailableUntil: input.until ?? null,
            status: item.status === "in_session" ? item.status : "unavailable",
            statusReason: reason,
          }
        : item,
    ),
    bookings: db.bookings.map((booking) =>
      booking.therapistId === person.id && (booking.status === "booked" || booking.status === "checked_in") && new Date(booking.startsAt).getTime() > new Date(when).getTime()
        ? { ...booking, needsReassignment: true }
        : booking,
    ),
  };
  next = log(next, actor.accountId, person.branchId, "Marked unavailable", `${person.name}: ${reason}`, when);
  return ok(next, { therapistId: person.id });
}

export function clearUnavailable(db: PosDatabase, actor: Actor, therapistId: string, at?: string): OpResult<{ therapistId: string }> {
  const person = db.therapists.find((item) => item.id === therapistId);
  if (!person) return fail("That therapist was not found.");
  const denied = branchAllowed(actor, person.branchId);
  if (denied) return fail(denied);
  const when = stamp(at);
  let next: PosDatabase = {
    ...db,
    therapists: db.therapists.map((item) =>
      item.id === therapistId ? { ...item, manualUnavailable: false, unavailableUntil: null } : item,
    ),
  };
  next = releaseTherapist(next, therapistId, new Date(when));
  next = log(next, actor.accountId, person.branchId, "Cleared unavailable", `${person.name} can be booked again when the shift allows it.`, when);
  return ok(next, { therapistId });
}

export function saveSchedule(db: PosDatabase, actor: Actor, input: Omit<Schedule, "synthetic"> & { at?: string }): OpResult<{ scheduleId: string }> {
  const denied = branchAllowed(actor, input.branchId);
  if (denied) return fail(denied);
  if (new Date(input.endsAt).getTime() <= new Date(input.startsAt).getTime()) return fail("The end must be after the start. An overnight shift ends the next morning.");
  const when = stamp(input.at);
  const schedule: Schedule = { ...input, synthetic: true };
  const exists = db.schedules.some((row) => row.id === schedule.id);
  const next = log(
    {
      ...db,
      schedules: exists ? db.schedules.map((row) => (row.id === schedule.id ? schedule : row)) : [...db.schedules, schedule],
    },
    actor.accountId,
    input.branchId,
    exists ? "Updated schedule" : "Added schedule",
    `${input.kind} saved. Sessions may cross midnight when the shift does.`,
    when,
  );
  return ok(next, { scheduleId: schedule.id });
}

function receiptNo(db: PosDatabase, branchCode: string, at: string): string {
  const day = new Date(at);
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila", year: "numeric", month: "2-digit", day: "2-digit" }).format(day).replace(/-/g, "");
  const prefix = `${branchCode}-${parts}-`;
  let seq = db.payments.filter((payment) => payment.receiptNo.startsWith(prefix)).length + 1;
  let value = `${prefix}${String(seq).padStart(4, "0")}`;
  while (db.payments.some((payment) => payment.receiptNo === value)) {
    seq += 1;
    value = `${prefix}${String(seq).padStart(4, "0")}`;
  }
  return value;
}

export function takePayment(
  db: PosDatabase,
  actor: Actor,
  input: {
    operationId: string;
    branchId: string;
    sessionIds: string[];
    productLines: { productId: string; quantity: number }[];
    addonIds: string[];
    discountCentavos: number;
    method: PaymentMethod;
    tenderedCentavos: number | null;
    reference: string | null;
    confirm: boolean;
    at?: string;
  },
): OpResult<{ paymentId: string; receiptNo: string; changeCentavos: number }> {
  const operationId = input.operationId.trim();
  if (!operationId) return fail("The payment is missing an operation id.");
  const existing = db.payments.find((payment) => payment.operationId === operationId);
  if (existing) return ok(db, { paymentId: existing.id, receiptNo: existing.receiptNo, changeCentavos: existing.changeCentavos ?? 0 });
  const denied = branchAllowed(actor, input.branchId);
  if (denied) return fail(denied);
  if (!input.confirm) return fail("Confirm the payment before marking it paid.");
  const when = stamp(input.at);
  const sessions = input.sessionIds.map((id) => db.sessions.find((session) => session.id === id));
  if (sessions.some((session) => !session)) return fail("A selected service was not found.");
  const picked = sessions.filter((session): session is Session => Boolean(session));
  if (picked.some((session) => session.branchId !== input.branchId)) return fail("Every service on the ticket must be from this branch.");
  if (picked.some((session) => session.status !== "finished" || session.paymentStatus !== "unpaid")) {
    return fail("Only a finished, unpaid service can be added to the ticket.");
  }
  if (picked.some((session) => session.priceCentavos === null)) return fail("A service on this ticket has no published price.");
  let subtotal = picked.reduce((sum, session) => sum + (session.priceCentavos ?? 0), 0);
  const labels = picked.map((session) => db.services.find((service) => service.id === session.serviceId)?.name ?? "Service");
  const productLines: Payment["productLines"] = [];
  let stockDb = db;
  for (const line of input.productLines) {
    const product = db.products.find((item) => item.id === line.productId);
    if (!product || !product.active || product.kind !== "retail") return fail("Only a retail product can be sold from the cart.");
    if (product.priceCentavos === null) return fail(`${product.name} has no sample price.`);
    if (!Number.isInteger(line.quantity) || line.quantity <= 0) return fail("Enter a retail quantity.");
    const row = stockDb.stock.find((item) => item.branchId === input.branchId && item.productId === product.id);
    if (!row || row.onHand === null) return fail(`${product.name} has no count at this branch.`);
    if (row.onHand < line.quantity) return fail(`Not enough ${product.name} on hand.`);
    subtotal += product.priceCentavos * line.quantity;
    labels.push(product.name);
    productLines.push({ productId: product.id, quantity: line.quantity, unitPriceCentavos: product.priceCentavos });
    stockDb = {
      ...stockDb,
      stock: stockDb.stock.map((item) => (item.id === row.id ? { ...item, onHand: (item.onHand ?? 0) - line.quantity } : item)),
    };
  }
  for (const addonId of input.addonIds) {
    const addon = db.services.find((item) => item.id === addonId);
    if (!addon || addon.kind !== "addon" || !addon.active) return fail("That add-on is not available.");
    if (addon.recipe.length > 0) return fail("Add-ons that use supplies belong on the session, not a second deduction at checkout.");
    if (addon.priceCentavos === null) return fail(`${addon.name} has no published price.`);
    subtotal += addon.priceCentavos;
    labels.push(addon.name);
  }
  if (picked.length === 0 && productLines.length === 0 && input.addonIds.length === 0) return fail("Add a finished service, add-on, or retail item.");
  if (!Number.isInteger(input.discountCentavos) || input.discountCentavos < 0 || input.discountCentavos > subtotal) {
    return fail("The discount must be between zero and the ticket total.");
  }
  const amount = subtotal - input.discountCentavos;
  let change = 0;
  let tendered: number | null = null;
  let reference: string | null = null;
  if (input.method === "cash") {
    if (input.tenderedCentavos === null || !Number.isInteger(input.tenderedCentavos) || input.tenderedCentavos < amount) {
      return fail("Enter cash tendered that covers the amount due.");
    }
    tendered = input.tenderedCentavos;
    change = input.tenderedCentavos - amount;
  } else {
    reference = input.reference?.trim() ?? "";
    if (!reference) return fail("Enter the GCash, Maya, or card reference.");
  }
  const branch = db.branches.find((item) => item.id === input.branchId);
  const paymentId = nextId("pay");
  const payment: Payment = {
    id: paymentId,
    branchId: input.branchId,
    receiptNo: receiptNo(db, branch?.code ?? "POS", when),
    amountCentavos: amount,
    discountCentavos: input.discountCentavos,
    method: input.method,
    status: "paid",
    paidAt: when,
    serviceLabel: labels.join(", "),
    operationId,
    reference,
    tenderedCentavos: tendered,
    changeCentavos: change,
    sessionIds: picked.map((session) => session.id),
    productLines,
    serviceId: picked[0]?.serviceId ?? input.addonIds[0] ?? null,
    therapistId: picked[0]?.therapistId ?? null,
    synthetic: true,
    sample: true,
  };
  const retailMoves: StockMovement[] = productLines.map((line) => {
    const product = db.products.find((item) => item.id === line.productId);
    return {
      id: nextId("mov"),
      branchId: input.branchId,
      productId: line.productId,
      quantity: -line.quantity,
      unit: product?.unit ?? "piece",
      reason: `Retail sale ${payment.receiptNo}`,
      at: when,
      actorAccountId: actor.accountId,
      kind: "retail",
      sourceId: payment.id,
      synthetic: true,
      sample: true,
    };
  });
  let next: PosDatabase = {
    ...stockDb,
    payments: [...db.payments, payment],
    movements: [...stockDb.movements, ...retailMoves],
    sessions: stockDb.sessions.map((session) => (payment.sessionIds.includes(session.id) ? { ...session, paymentStatus: "paid" } : session)),
    carts: stockDb.carts.filter((line) => line.branchId !== input.branchId || !productLines.some((product) => product.productId === line.itemId)),
  };
  next = log(
    next,
    actor.accountId,
    input.branchId,
    "Recorded payment",
    `Receipt ${payment.receiptNo}. ${payment.method}. Service supplies were not deducted again.`,
    when,
  );
  return ok(next, { paymentId, receiptNo: payment.receiptNo, changeCentavos: change });
}

export function refundPayment(
  db: PosDatabase,
  actor: Actor,
  input: { paymentId: string; amountCentavos: number; reason: string; restockRetail: boolean; at?: string },
): OpResult<{ refundId: string }> {
  const denied = ownerOnly(actor);
  if (denied) return fail(denied);
  const payment = db.payments.find((item) => item.id === input.paymentId);
  if (!payment) return fail("That payment was not found.");
  if (payment.status === "void") return fail("A voided payment cannot be refunded.");
  if (payment.status !== "paid") return fail("Only a paid ticket can be refunded.");
  const reason = input.reason.trim();
  if (!reason) return fail("Enter the reason for the refund.");
  const already = db.refunds.filter((refund) => refund.paymentId === payment.id).reduce((sum, refund) => sum + refund.amountCentavos, 0);
  if (!Number.isInteger(input.amountCentavos) || input.amountCentavos <= 0 || input.amountCentavos > payment.amountCentavos - already) {
    return fail("The refund must be within the amount still on the original payment.");
  }
  if (input.restockRetail && input.amountCentavos !== payment.amountCentavos - already) {
    return fail("Return retail stock only when this refund closes the original payment.");
  }
  const when = stamp(input.at);
  const refundId = nextId("refund");
  let next: PosDatabase = {
    ...db,
    refunds: [
      ...db.refunds,
      {
        id: refundId,
        paymentId: payment.id,
        branchId: payment.branchId,
        amountCentavos: input.amountCentavos,
        postedAt: when,
        reason,
        approvedByAccountId: actor.accountId,
        restockRetail: input.restockRetail,
        synthetic: true,
        sample: true,
      },
    ],
  };
  if (input.restockRetail) {
    next = {
      ...next,
      stock: next.stock.map((row) => {
        const line = payment.productLines.find((item) => item.productId === row.productId && row.branchId === payment.branchId);
        if (!line || row.onHand === null) return row;
        return { ...row, onHand: row.onHand + line.quantity };
      }),
      movements: [
        ...next.movements,
        ...payment.productLines.map((line) => ({
          id: nextId("mov"),
          branchId: payment.branchId,
          productId: line.productId,
          quantity: line.quantity,
          unit: db.products.find((product) => product.id === line.productId)?.unit ?? "piece",
          reason: `Resalable return for ${payment.receiptNo}`,
          at: when,
          actorAccountId: actor.accountId,
          kind: "restock" as const,
          sourceId: payment.id,
          synthetic: true as const,
          sample: true as const,
        })),
      ],
    };
  }
  const owner = db.accounts.find((account) => account.id === actor.accountId);
  next = log(
    next,
    actor.accountId,
    payment.branchId,
    "Approved refund",
    `Original receipt ${payment.receiptNo}. Approved by ${owner?.displayName ?? "owner"}. Consumed supplies stay consumed.`,
    when,
  );
  return ok(next, { refundId });
}

export function voidPayment(db: PosDatabase, actor: Actor, input: { paymentId: string; reason: string; at?: string }): OpResult<{ paymentId: string }> {
  const denied = ownerOnly(actor);
  if (denied) return fail(denied);
  const payment = db.payments.find((item) => item.id === input.paymentId);
  if (!payment) return fail("That payment was not found.");
  if (payment.status === "void") return ok(db, { paymentId: payment.id });
  if (payment.status !== "paid") return fail("Only a paid ticket can be voided.");
  if (db.refunds.some((refund) => refund.paymentId === payment.id)) return fail("This payment already has a refund, so voiding it would reverse it twice.");
  const reason = input.reason.trim();
  if (!reason) return fail("Enter the reason for the void.");
  const when = stamp(input.at);
  const next = log(
    { ...db, payments: db.payments.map((item) => (item.id === payment.id ? { ...item, status: "void" } : item)) },
    actor.accountId,
    payment.branchId,
    "Voided payment",
    `Original receipt ${payment.receiptNo} stays on file. ${reason}`,
    when,
  );
  return ok(next, { paymentId: payment.id });
}

function stockChange(
  db: PosDatabase,
  actor: Actor,
  input: { branchId: string; productId: string; quantity: number; reason: string; kind: StockMovement["kind"]; sourceId: string | null; at?: string },
): OpResult<{ movementId: string }> {
  const denied = input.kind === "adjustment" ? ownerOnly(actor) : branchAllowed(actor, input.branchId);
  if (denied) return fail(denied);
  const reason = input.reason.trim();
  if (!reason) return fail("Enter a reason.");
  const row = db.stock.find((item) => item.branchId === input.branchId && item.productId === input.productId);
  const product = db.products.find((item) => item.id === input.productId);
  if (!row || !product) return fail("That stock row was not found.");
  if (row.onHand === null) return fail("The count is unavailable, so this movement cannot be posted.");
  if (!Number.isFinite(input.quantity) || input.quantity === 0) return fail("Enter a quantity.");
  if (row.onHand + input.quantity < 0) return fail("That would take the count below zero.");
  const when = stamp(input.at);
  const movement: StockMovement = {
    id: nextId("mov"),
    branchId: input.branchId,
    productId: input.productId,
    quantity: input.quantity,
    unit: row.unit,
    reason,
    at: when,
    actorAccountId: actor.accountId,
    kind: input.kind,
    sourceId: input.sourceId,
    synthetic: true,
    sample: true,
  };
  const next = log(
    {
      ...db,
      stock: db.stock.map((item) => (item.id === row.id ? { ...item, onHand: (item.onHand ?? 0) + input.quantity } : item)),
      movements: [...db.movements, movement],
    },
    actor.accountId,
    input.branchId,
    input.kind === "receive" ? "Received stock" : input.kind === "waste" ? "Recorded waste" : "Adjusted stock",
    `${product.name}: ${input.quantity > 0 ? "+" : ""}${input.quantity} ${row.unit}. ${reason}`,
    when,
  );
  return ok(next, { movementId: movement.id });
}

export const receiveStock = (db: PosDatabase, actor: Actor, input: { branchId: string; productId: string; quantity: number; reason: string; at?: string }) =>
  stockChange(db, actor, { ...input, quantity: Math.abs(input.quantity), kind: "receive", sourceId: null });

export const recordWaste = (db: PosDatabase, actor: Actor, input: { branchId: string; productId: string; quantity: number; reason: string; at?: string }) =>
  stockChange(db, actor, { ...input, quantity: -Math.abs(input.quantity), kind: "waste", sourceId: null });

export const adjustStock = (db: PosDatabase, actor: Actor, input: { branchId: string; productId: string; quantity: number; reason: string; at?: string }) =>
  stockChange(db, actor, { ...input, kind: "adjustment", sourceId: null });

export function physicalCount(
  db: PosDatabase,
  actor: Actor,
  input: { branchId: string; productId: string; counted: number; at?: string },
): OpResult<{ discrepancy: boolean }> {
  const denied = branchAllowed(actor, input.branchId);
  if (denied) return fail(denied);
  const row = db.stock.find((item) => item.branchId === input.branchId && item.productId === input.productId);
  if (!row) return fail("That stock row was not found.");
  if (!Number.isInteger(input.counted) || input.counted < 0) return fail("Enter the counted quantity.");
  const when = stamp(input.at);
  const expected = row.onHand;
  const movement: StockMovement = {
    id: nextId("mov"),
    branchId: input.branchId,
    productId: input.productId,
    quantity: input.counted - (expected ?? 0),
    unit: row.unit,
    reason: expected === null ? "First count" : `Physical count. Book was ${expected}.`,
    at: when,
    actorAccountId: actor.accountId,
    kind: "count",
    sourceId: null,
    synthetic: true,
    sample: true,
  };
  let next: PosDatabase = {
    ...db,
    stock: db.stock.map((item) => (item.id === row.id ? { ...item, onHand: input.counted } : item)),
    movements: [...db.movements, movement],
    branches: db.branches.map((branch) => (branch.id === input.branchId ? { ...branch, stockSnapshot: "ready" } : branch)),
  };
  const mismatch = expected !== null && expected !== input.counted;
  if (mismatch) {
    next = {
      ...next,
      clearances: [
        ...next.clearances,
        {
          id: nextId("clear"),
          branchId: input.branchId,
          productId: input.productId,
          sessionId: null,
          actualQuantity: input.counted,
          note: `Count ${input.counted} did not match the book ${expected}. Actual usage already posted is unchanged. Waiting for the owner.`,
          at: when,
          actorAccountId: actor.accountId,
          used: false,
          synthetic: true,
        },
      ],
    };
  }
  next = log(
    next,
    actor.accountId,
    input.branchId,
    "Physical count",
    mismatch ? `Book ${expected}, counted ${input.counted}. Owner resolution is required. Posted usage stays as it was.` : `Count matches the book at ${input.counted}.`,
    when,
  );
  return ok(next, { discrepancy: mismatch });
}

export function resolveShortage(
  db: PosDatabase,
  actor: Actor,
  input: { branchId: string; productId: string; actualQuantity: number; note: string; at?: string },
): OpResult<{ clearanceId: string }> {
  const denied = ownerOnly(actor);
  if (denied) return fail(denied);
  const note = input.note.trim();
  if (!note) return fail("Write how the shortage was resolved.");
  if (!Number.isInteger(input.actualQuantity) || input.actualQuantity < 0) return fail("Enter the quantity that was actually used.");
  const when = stamp(input.at);
  const clearanceId = nextId("clear");
  const next = log(
    {
      ...db,
      clearances: [
        ...db.clearances,
        {
          id: clearanceId,
          branchId: input.branchId,
          productId: input.productId,
          sessionId: null,
          actualQuantity: input.actualQuantity,
          note,
          at: when,
          actorAccountId: actor.accountId,
          used: false,
          synthetic: true,
        },
      ],
    },
    actor.accountId,
    input.branchId,
    "Resolved shortage",
    note,
    when,
  );
  return ok(next, { clearanceId });
}

export function dispatchTransfer(
  db: PosDatabase,
  actor: Actor,
  input: { fromBranchId: string; toBranchId: string; productId: string; quantity: number; reason: string; at?: string },
): OpResult<{ transferId: string }> {
  const denied = branchAllowed(actor, input.fromBranchId);
  if (denied) return fail(denied);
  if (input.fromBranchId === input.toBranchId) return fail("Choose two different branches.");
  if (!db.branches.some((branch) => branch.id === input.toBranchId)) return fail("That destination is not an enabled POS branch.");
  if (!Number.isInteger(input.quantity) || input.quantity <= 0) return fail("Enter a quantity to send.");
  const reason = input.reason.trim();
  if (!reason) return fail("Enter a reason.");
  const row = db.stock.find((item) => item.branchId === input.fromBranchId && item.productId === input.productId);
  if (!row || row.onHand === null) return fail("The sending branch has no count for that item.");
  if (row.onHand < input.quantity) return fail("The sending branch does not have that much on hand.");
  const when = stamp(input.at);
  const transferId = nextId("xfer");
  const next = log(
    {
      ...db,
      stock: db.stock.map((item) => (item.id === row.id ? { ...item, onHand: (item.onHand ?? 0) - input.quantity } : item)),
      transfers: [
        ...db.transfers,
        {
          id: transferId,
          fromBranchId: input.fromBranchId,
          toBranchId: input.toBranchId,
          productId: input.productId,
          quantity: input.quantity,
          status: "in_transit",
          unit: row.unit,
          reason,
          dispatchedAt: when,
          receivedAt: null,
          dispatchedBy: actor.accountId,
          receivedBy: null,
          synthetic: true,
          sample: true,
        },
      ],
      movements: [
        ...db.movements,
        {
          id: nextId("mov"),
          branchId: input.fromBranchId,
          productId: input.productId,
          quantity: -input.quantity,
          unit: row.unit,
          reason: `Dispatched transfer. ${reason}`,
          at: when,
          actorAccountId: actor.accountId,
          kind: "transfer_out",
          sourceId: transferId,
          synthetic: true,
          sample: true,
        },
      ],
    },
    actor.accountId,
    input.fromBranchId,
    "Dispatched transfer",
    `${input.quantity} ${row.unit} left the branch and are in transit.`,
    when,
  );
  return ok(next, { transferId });
}

export function receiveTransfer(db: PosDatabase, actor: Actor, transferId: string, at?: string): OpResult<{ transferId: string }> {
  const transfer = db.transfers.find((item) => item.id === transferId);
  if (!transfer) return fail("That transfer was not found.");
  if (transfer.status === "received") return ok(db, { transferId });
  if (transfer.status !== "in_transit") return fail("Only an in-transit transfer can be received.");
  const denied = actor.role === "owner" ? null : branchAllowed(actor, transfer.toBranchId);
  if (denied) return fail(denied);
  const row = db.stock.find((item) => item.branchId === transfer.toBranchId && item.productId === transfer.productId);
  if (!row) return fail("The receiving branch has no stock row for that item.");
  if (row.onHand === null) return fail("The receiving count is unavailable. Record a count before receiving.");
  const when = stamp(at);
  const next = log(
    {
      ...db,
      stock: db.stock.map((item) => (item.id === row.id ? { ...item, onHand: (item.onHand ?? 0) + transfer.quantity } : item)),
      transfers: db.transfers.map((item) =>
        item.id === transfer.id ? { ...item, status: "received", receivedAt: when, receivedBy: actor.accountId } : item,
      ),
      movements: [
        ...db.movements,
        {
          id: nextId("mov"),
          branchId: transfer.toBranchId,
          productId: transfer.productId,
          quantity: transfer.quantity,
          unit: transfer.unit,
          reason: "Received transfer",
          at: when,
          actorAccountId: actor.accountId,
          kind: "transfer_in",
          sourceId: transfer.id,
          synthetic: true,
          sample: true,
        },
      ],
    },
    actor.accountId,
    transfer.toBranchId,
    "Received transfer",
    `${transfer.quantity} ${transfer.unit} left in-transit and are now on hand.`,
    when,
  );
  return ok(next, { transferId });
}

export function setOpeningFloat(db: PosDatabase, actor: Actor, input: { shiftId: string; amountCentavos: number; at?: string }): OpResult<{ shiftId: string }> {
  const shift = db.shifts.find((item) => item.id === input.shiftId);
  if (!shift || shift.status !== "open") return fail("There is no open shift to update.");
  if (actor.role !== "owner" && actor.accountId !== shift.accountId) return fail("You can set the float only on your own shift.");
  if (!Number.isInteger(input.amountCentavos) || input.amountCentavos < 0) return fail("Enter the opening cash.");
  const when = stamp(input.at);
  const next = log(
    { ...db, shifts: db.shifts.map((item) => (item.id === shift.id ? { ...item, openingFloatCentavos: input.amountCentavos } : item)) },
    actor.accountId,
    shift.branchId,
    "Set opening float",
    "Opening cash was recorded. Digital payments stay separate.",
    when,
  );
  return ok(next, { shiftId: shift.id });
}

export function addExpense(
  db: PosDatabase,
  actor: Actor,
  input: { branchId: string; shiftId: string | null; amountCentavos: number; reason: string; at?: string },
): OpResult<{ expenseId: string }> {
  const denied = branchAllowed(actor, input.branchId);
  if (denied) return fail(denied);
  const reason = input.reason.trim();
  if (!reason) return fail("Enter what the cash was spent on.");
  if (!Number.isInteger(input.amountCentavos) || input.amountCentavos <= 0) return fail("Enter the expense amount.");
  const when = stamp(input.at);
  const expense: Expense = {
    id: nextId("exp"),
    branchId: input.branchId,
    shiftId: input.shiftId,
    amountCentavos: input.amountCentavos,
    reason,
    status: "pending",
    at: when,
    actorAccountId: actor.accountId,
    approvedByAccountId: null,
    synthetic: true,
    sample: true,
  };
  const next = log({ ...db, expenses: [...db.expenses, expense] }, actor.accountId, input.branchId, "Requested expense", reason, when);
  return ok(next, { expenseId: expense.id });
}

export function approveExpense(db: PosDatabase, actor: Actor, expenseId: string, approve: boolean, at?: string): OpResult<{ expenseId: string }> {
  const denied = ownerOnly(actor);
  if (denied) return fail(denied);
  const expense = db.expenses.find((item) => item.id === expenseId);
  if (!expense || expense.status !== "pending") return fail("That expense is not waiting for approval.");
  const when = stamp(at);
  const next = log(
    {
      ...db,
      expenses: db.expenses.map((item) =>
        item.id === expenseId ? { ...item, status: approve ? "approved" : "rejected", approvedByAccountId: actor.accountId } : item,
      ),
    },
    actor.accountId,
    expense.branchId,
    approve ? "Approved expense" : "Rejected expense",
    expense.reason,
    when,
  );
  return ok(next, { expenseId });
}

export interface ShiftFigures {
  cashInCentavos: number;
  cashRefundCentavos: number;
  expenseCentavos: number;
  expectedCentavos: number;
  digitalCentavos: number;
  varianceCentavos: number | null;
}

export function shiftFigures(db: PosDatabase, shiftId: string, at = new Date()): ShiftFigures | null {
  const shift = db.shifts.find((item) => item.id === shiftId);
  if (!shift || !shift.branchId) return null;
  const start = new Date(shift.startedAt).getTime();
  const end = new Date(shift.closedAt ?? at.toISOString()).getTime();
  const inside = (iso: string) => {
    const time = new Date(iso).getTime();
    return time >= start && time <= end;
  };
  const paid = db.payments.filter((payment) => payment.branchId === shift.branchId && payment.status === "paid" && inside(payment.paidAt));
  const refundOf = (method: PaymentMethod) =>
    db.refunds
      .filter((refund) => refund.branchId === shift.branchId && inside(refund.postedAt))
      .filter((refund) => db.payments.find((payment) => payment.id === refund.paymentId)?.method === method)
      .reduce((sum, refund) => sum + refund.amountCentavos, 0);
  const cashIn = paid.filter((payment) => payment.method === "cash").reduce((sum, payment) => sum + payment.amountCentavos, 0);
  const cashRefund = refundOf("cash");
  const digital = paid.filter((payment) => payment.method !== "cash").reduce((sum, payment) => sum + payment.amountCentavos, 0) - (refundOf("gcash") + refundOf("maya") + refundOf("card"));
  const expense = db.expenses
    .filter((item) => item.branchId === shift.branchId && item.status === "approved" && inside(item.at))
    .reduce((sum, item) => sum + item.amountCentavos, 0);
  const expected = shift.openingFloatCentavos + cashIn - cashRefund - expense;
  return {
    cashInCentavos: cashIn,
    cashRefundCentavos: cashRefund,
    expenseCentavos: expense,
    expectedCentavos: expected,
    digitalCentavos: digital,
    varianceCentavos: shift.countedCashCentavos === null ? null : shift.countedCashCentavos - expected,
  };
}

export function closeShift(db: PosDatabase, actor: Actor, input: { shiftId: string; countedCashCentavos: number; at?: string }): OpResult<{ varianceCentavos: number }> {
  const shift = db.shifts.find((item) => item.id === input.shiftId);
  if (!shift || shift.status !== "open") return fail("There is no open shift to close.");
  if (actor.role !== "owner" && actor.accountId !== shift.accountId) return fail("You can close only your own shift.");
  if (!Number.isInteger(input.countedCashCentavos) || input.countedCashCentavos < 0) return fail("Enter the counted cash.");
  const when = stamp(input.at);
  const draft = { ...db, shifts: db.shifts.map((item) => (item.id === shift.id ? { ...item, countedCashCentavos: input.countedCashCentavos, closedAt: when, status: "closed" as const } : item)) };
  const figures = shiftFigures(draft, shift.id, new Date(when));
  if (!figures || figures.varianceCentavos === null) return fail("The shift figures could not be calculated.");
  const next = log(draft, actor.accountId, shift.branchId, "Closed shift", `Counted cash variance ${figures.varianceCentavos} centavos. Digital payments are not in the drawer.`, when);
  return ok(next, { varianceCentavos: figures.varianceCentavos });
}

export function saveCommissionRule(db: PosDatabase, actor: Actor, input: Omit<CommissionRule, "synthetic">): OpResult<{ ruleId: string }> {
  const denied = ownerOnly(actor);
  if (denied) return fail(denied);
  if (input.rateBps !== null && (!Number.isInteger(input.rateBps) || input.rateBps < 0 || input.rateBps > 10_000)) {
    return fail("A rate is basis points from 0 to 10000, or left unset.");
  }
  const rule: CommissionRule = { ...input, id: input.id || nextId("rule"), synthetic: true };
  const exists = db.commissionRules.some((item) => item.id === rule.id);
  const next = log(
    { ...db, commissionRules: exists ? db.commissionRules.map((item) => (item.id === rule.id ? rule : item)) : [...db.commissionRules, rule] },
    actor.accountId,
    input.branchId,
    "Saved commission rule",
    input.rateBps === null ? "The rate is still unset." : `Rate set to ${input.rateBps} basis points.`,
    new Date().toISOString(),
  );
  return ok(next, { ruleId: rule.id });
}

export function addCommissionAdjustment(
  db: PosDatabase,
  actor: Actor,
  input: { branchId: string; therapistId: string; amountCentavos: number; reason: string; at?: string },
): OpResult<{ adjustmentId: string }> {
  const denied = branchAllowed(actor, input.branchId);
  if (denied) return fail(denied);
  const reason = input.reason.trim();
  if (!reason) return fail("Enter the reason for the adjustment.");
  if (!Number.isInteger(input.amountCentavos) || input.amountCentavos === 0) return fail("Enter a non-zero adjustment.");
  const when = stamp(input.at);
  const adjustment: CommissionAdjustment = {
    id: nextId("adj"),
    branchId: input.branchId,
    therapistId: input.therapistId,
    amountCentavos: input.amountCentavos,
    reason,
    status: "pending",
    at: when,
    actorAccountId: actor.accountId,
    approvedByAccountId: null,
    synthetic: true,
  };
  const next = log({ ...db, commissionAdjustments: [...db.commissionAdjustments, adjustment] }, actor.accountId, input.branchId, "Requested commission adjustment", reason, when);
  return ok(next, { adjustmentId: adjustment.id });
}

export function approveAdjustment(db: PosDatabase, actor: Actor, adjustmentId: string, at?: string): OpResult<{ adjustmentId: string }> {
  const denied = ownerOnly(actor);
  if (denied) return fail(denied);
  const adjustment = db.commissionAdjustments.find((item) => item.id === adjustmentId);
  if (!adjustment || adjustment.status !== "pending") return fail("That adjustment is not waiting.");
  const when = stamp(at);
  const next = log(
    {
      ...db,
      commissionAdjustments: db.commissionAdjustments.map((item) =>
        item.id === adjustmentId ? { ...item, status: "approved", approvedByAccountId: actor.accountId } : item,
      ),
    },
    actor.accountId,
    adjustment.branchId,
    "Approved commission adjustment",
    adjustment.reason,
    when,
  );
  return ok(next, { adjustmentId });
}

export function saveSmsTemplate(db: PosDatabase, actor: Actor, input: Omit<SmsTemplate, "synthetic">): OpResult<{ templateId: string }> {
  const denied = ownerOnly(actor);
  if (denied) return fail(denied);
  if (!input.name.trim() || !input.body.trim()) return fail("Enter a template name and message.");
  const template: SmsTemplate = { ...input, id: input.id || nextId("sms"), name: input.name.trim(), body: input.body.trim(), synthetic: true };
  const exists = db.smsTemplates.some((item) => item.id === template.id);
  const next = log(
    { ...db, smsTemplates: exists ? db.smsTemplates.map((item) => (item.id === template.id ? template : item)) : [...db.smsTemplates, template] },
    actor.accountId,
    null,
    "Saved SMS template",
    "Sending stays off until a provider is configured.",
    new Date().toISOString(),
  );
  return ok(next, { templateId: template.id });
}

export function queueSmsPreview(
  db: PosDatabase,
  actor: Actor,
  input: { branchId: string; customerId: string; templateId: string; at?: string },
): OpResult<{ previewId: string }> {
  const denied = branchAllowed(actor, input.branchId);
  if (denied) return fail(denied);
  if (db.settings.smsProviderConfigured) return fail("A provider is configured, but this demo still does not send messages.");
  const customer = db.customers.find((item) => item.id === input.customerId);
  const template = db.smsTemplates.find((item) => item.id === input.templateId);
  if (!customer || !template) return fail("Choose a customer and a template.");
  const when = stamp(input.at);
  const preview: SmsPreview = {
    id: nextId("preview"),
    branchId: input.branchId,
    customerId: customer.id,
    templateId: template.id,
    body: template.body.replaceAll("{name}", customer.name),
    consent: customer.smsConsent,
    status: "preview",
    at: when,
    synthetic: true,
  };
  const next = log({ ...db, smsQueue: [...db.smsQueue, preview] }, actor.accountId, input.branchId, "Queued SMS preview", "Nothing was sent.", when);
  return ok(next, { previewId: preview.id });
}

export function saveService(
  db: PosDatabase,
  actor: Actor,
  input: {
    id?: string;
    name: string;
    category: string;
    durationMinutes: number;
    priceCentavos: number | null;
    kind: "service" | "addon";
    branchCodes: BranchCode[];
    recipe: RecipeLine[];
    cleaningBufferMinutes: number;
    active: boolean;
    at?: string;
  },
): OpResult<{ serviceId: string }> {
  const denied = ownerOnly(actor);
  if (denied) return fail(denied);
  const name = input.name.trim();
  const category = input.category.trim();
  if (!name || !category) return fail("Enter a name and a category.");
  if (!Number.isInteger(input.durationMinutes) || input.durationMinutes < 0) return fail("Enter the duration in minutes.");
  if (input.priceCentavos !== null && (!Number.isInteger(input.priceCentavos) || input.priceCentavos < 0)) return fail("Enter the price in centavos, or leave it unpublished.");
  if (!Number.isInteger(input.cleaningBufferMinutes) || input.cleaningBufferMinutes < 0) return fail("Enter the cleaning buffer in minutes.");
  for (const line of input.recipe) {
    if (!db.products.some((product) => product.id === line.productId) || !Number.isInteger(line.quantity) || line.quantity <= 0) {
      return fail("Each supply line needs a known product and a positive quantity.");
    }
  }
  const when = stamp(input.at);
  const existing = input.id ? db.services.find((item) => item.id === input.id) : undefined;
  const service: ServiceItem = {
    id: existing?.id ?? nextId("svc"),
    name,
    category,
    durationMinutes: input.durationMinutes,
    durationLabel: input.kind === "addon" ? "Add-on" : `${input.durationMinutes} minutes`,
    priceCentavos: input.priceCentavos,
    source: existing?.source ?? "sample",
    sample: existing?.sample ?? true,
    active: input.active,
    kind: input.kind,
    branchCodes: input.branchCodes,
    recipe: input.recipe.map((line) => ({ ...line })),
    cleaningBufferMinutes: input.cleaningBufferMinutes,
  };
  const next = log(
    { ...db, services: existing ? db.services.map((item) => (item.id === service.id ? service : item)) : [...db.services, service] },
    actor.accountId,
    null,
    existing ? "Updated service" : "Added service",
    "The price and supply recipe are snapshotted when a session starts. Past sessions keep their own copy.",
    when,
  );
  return ok(next, { serviceId: service.id });
}

export function saveProduct(
  db: PosDatabase,
  actor: Actor,
  input: { id?: string; name: string; unit: string; priceCentavos: number | null; kind: "retail" | "consumable"; active: boolean; threshold?: number; at?: string },
): OpResult<{ productId: string }> {
  const denied = ownerOnly(actor);
  if (denied) return fail(denied);
  const name = input.name.trim();
  const unit = input.unit.trim();
  if (!name || !unit) return fail("Enter a name and a base unit.");
  if (input.priceCentavos !== null && (!Number.isInteger(input.priceCentavos) || input.priceCentavos < 0)) return fail("Enter the price in centavos.");
  const when = stamp(input.at);
  const existing = input.id ? db.products.find((item) => item.id === input.id) : undefined;
  const product: ProductItem = {
    id: existing?.id ?? nextId("prod"),
    name,
    unit,
    priceCentavos: input.priceCentavos,
    kind: input.kind,
    source: "sample",
    sample: true,
    active: input.active,
  };
  let stock = db.stock;
  if (!existing) {
    stock = [
      ...stock,
      ...db.branches.map((branch) => ({
        id: nextId("stk"),
        branchId: branch.id,
        productId: product.id,
        onHand: branch.stockSnapshot === "unavailable" ? null : 0,
        unit,
        threshold: input.threshold ?? 0,
        synthetic: true as const,
        sample: true as const,
      })),
    ];
  }
  const next = log(
    { ...db, products: existing ? db.products.map((item) => (item.id === product.id ? product : item)) : [...db.products, product], stock },
    actor.accountId,
    null,
    existing ? "Updated product" : "Added product",
    `${name} is tracked in ${unit}.`,
    when,
  );
  return ok(next, { productId: product.id });
}

export function saveAccount(
  db: PosDatabase,
  actor: Actor,
  input: {
    id?: string;
    username: string;
    displayName: string;
    role: Role;
    branchId: string | null;
    therapistId: string | null;
    active: boolean;
    at?: string;
  },
): OpResult<{ accountId: string }> {
  const denied = ownerOnly(actor);
  if (denied) return fail(denied);
  const username = input.username.trim().toLowerCase();
  const displayName = input.displayName.trim();
  if (!username || !displayName) return fail("Enter a username and a display name.");
  if (db.accounts.some((account) => account.username === username && account.id !== input.id)) return fail("That username is already in use.");
  if (input.role === "owner" && input.branchId) return fail("The owner account is not tied to one branch.");
  if (input.role !== "owner" && !input.branchId) return fail("Reception and staff accounts need a branch.");
  if (input.role === "owner" && input.active && db.accounts.some((account) => account.role === "owner" && account.active && account.id !== input.id)) {
    return fail("There is already an active owner.");
  }
  const when = stamp(input.at);
  const existing = input.id ? db.accounts.find((account) => account.id === input.id) : undefined;
  const accountId = existing?.id ?? nextId("acct");
  let therapists = db.therapists.map((person) => (person.accountId === accountId ? { ...person, accountId: null } : person));
  if (input.therapistId) {
    const person = therapists.find((item) => item.id === input.therapistId);
    if (!person) return fail("That therapist profile was not found.");
    if (input.branchId && person.branchId !== input.branchId) return fail("The therapist profile is on a different branch.");
    therapists = therapists.map((item) => (item.id === person.id ? { ...item, accountId } : item));
  }
  const account = {
    id: accountId,
    username,
    displayName,
    role: input.role,
    branchId: input.role === "owner" ? null : input.branchId,
    therapistId: input.therapistId,
    active: input.active,
    synthetic: true as const,
  };
  const next = log(
    {
      ...db,
      therapists,
      accounts: existing ? db.accounts.map((item) => (item.id === accountId ? account : item)) : [...db.accounts, account],
    },
    actor.accountId,
    account.branchId,
    existing ? "Updated account" : "Created account",
    `${displayName} · ${input.role}. No secret was stored.`,
    when,
  );
  return ok(next, { accountId });
}

export function approveAttendance(db: PosDatabase, actor: Actor, markId: string, at?: string): OpResult<{ markId: string }> {
  const denied = ownerOnly(actor);
  if (denied) return fail(denied);
  const mark = db.attendance.find((item) => item.id === markId);
  if (!mark) return fail("That punch was not found.");
  const when = stamp(at);
  const next = log(
    { ...db, attendance: db.attendance.map((item) => (item.id === markId ? { ...item, approved: true } : item)) },
    actor.accountId,
    mark.branchId,
    "Approved attendance",
    "The punch stays as it was recorded.",
    when,
  );
  return ok(next, { markId });
}

export function setCustomerConsent(
  db: PosDatabase,
  actor: Actor,
  input: { customerId: string; consent: "unknown" | "granted" | "denied"; at?: string },
): OpResult<{ customerId: string }> {
  const customer = db.customers.find((item) => item.id === input.customerId);
  if (!customer) return fail("That customer was not found.");
  if (actor.role === "staff") return fail("Staff accounts cannot change customer records.");
  const when = stamp(input.at);
  const next = log(
    { ...db, customers: db.customers.map((item) => (item.id === customer.id ? { ...item, smsConsent: input.consent } : item)) },
    actor.accountId,
    actor.branchId,
    "Updated SMS consent",
    `${customer.name} consent is ${input.consent}.`,
    when,
  );
  return ok(next, { customerId: customer.id });
}
