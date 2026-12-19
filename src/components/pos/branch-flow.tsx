"use client";

import { useMemo, useState } from "react";
import { usePos } from "@/components/pos/PosProvider";
import { EmptyState, PageIntro, Panel, PosButton, SampleBadge, StatusText, TherapistAvatar, usePageTitle } from "@/components/pos/ui";
import { formatManilaDateTime, formatManilaTime, fromManilaLocalInput, manilaDateKey } from "@/lib/pos/manila";
import { formatCentavos } from "@/lib/pos/money";
import {
  cancelBooking,
  checkIn,
  closeShift,
  createBooking,
  dispatchTransfer,
  earliestFreeAt,
  extendSession,
  finishSession,
  markNoShow,
  markRoomReady,
  moveToWaitlist,
  physicalCount,
  queueSmsPreview,
  reassignSession,
  receiveStock,
  recordWaste,
  rescheduleBooking,
  saveTherapist,
  setCustomerConsent,
  setOpeningFloat,
  setUnavailable,
  shiftFigures,
  startSession,
  takePayment,
  archiveTherapist,
  addExpense,
  clearUnavailable,
  type Alternative,
  type OpResult,
} from "@/lib/pos/ops";
import {
  bookingStatusLabel,
  customerById,
  paymentStatusLabel,
  productById,
  roomById,
  roomStatusLabel,
  serviceById,
  sessionStatusLabel,
  therapistById,
  therapistStatusLabel,
} from "@/lib/pos/select";
import type { PaymentMethod, PosDatabase } from "@/lib/pos/types";

function pesos(value: string): number | null {
  if (value.trim() === "") return 0;
  if (!/^\d+(\.\d{1,2})?$/.test(value.trim())) return null;
  const [whole, fraction = ""] = value.trim().split(".");
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
}

function useFeedback() {
  const pos = usePos();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [alternatives, setAlternatives] = useState<Alternative[]>([]);
  async function apply<T>(result: OpResult<T> | Promise<OpResult<T>>, success: string) {
    const settled = await result;
    if (settled.ok) {
      setError("");
      setNotice(success);
      setAlternatives([]);
    } else {
      setNotice("");
      setError(settled.error);
      setAlternatives(settled.alternatives ?? []);
    }
    return settled;
  }
  async function act<T>(
    name: string,
    payload: Record<string, unknown>,
    local: (database: PosDatabase, actor: Parameters<typeof pos.run>[0] extends (db: PosDatabase, actor: infer A) => unknown ? A : never) => OpResult<T>,
  ) {
    if (pos.live) return pos.command<T>(name, payload);
    return pos.run(local);
  }
  return { ...pos, error, notice, alternatives, apply, act, setError, setNotice };
}

function Feedback({ error, notice, alternatives }: { error: string; notice: string; alternatives: Alternative[] }) {
  return (
    <>
      {error ? (
        <p role="alert" className="text-sm font-semibold text-magenta">
          {error}
        </p>
      ) : null}
      {notice ? <p className="text-sm font-semibold text-plum">{notice}</p> : null}
      {alternatives.length > 0 ? (
        <p className="text-sm text-muted">Free instead: {alternatives.map((item) => item.name).join(", ")}</p>
      ) : null}
    </>
  );
}

function clockLabel(session: { status: string; endsAt: string }, now: Date) {
  if (session.status !== "in_session") return null;
  const delta = new Date(session.endsAt).getTime() - now.getTime();
  if (delta < 0) return `Overdue by ${Math.ceil(-delta / 60_000)} min`;
  return `${Math.ceil(delta / 60_000)} min left`;
}

export function WalkInScreen() {
  usePageTitle("New Walk-in");
  const { db, branch, act, apply, error, notice, alternatives, setError } = useFeedback();
  const [name, setName] = useState("");
  const [serviceId, setServiceId] = useState("sample-massage-60");
  const [therapistId, setTherapistId] = useState("");
  const [roomId, setRoomId] = useState("");
  const [time, setTime] = useState("");
  const [waitlist, setWaitlist] = useState(false);
  if (!db || !branch) return null;
  const services = db.services.filter((service) => service.active && service.kind === "service" && (service.branchCodes.length === 0 || service.branchCodes.includes(branch.code)));
  const therapists = db.therapists.filter((person) => person.branchId === branch.id && !person.archived);
  const rooms = db.rooms.filter((room) => room.branchId === branch.id);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    const starts = fromManilaLocalInput(time);
    if (!name.trim() || !serviceId || !therapistId || !starts) {
      setError("Enter a guest name, service, therapist, and requested time.");
      return;
    }
    const payload = {
      branchId: branch!.id,
      customerName: name,
      guest: true,
      serviceId,
      therapistId,
      roomId: roomId || null,
      startsAt: starts.toISOString(),
      waitlist,
    };
    const result = await apply(
      act("createBooking", payload, (database, actor) => createBooking(database, actor, payload)),
      waitlist ? "Added to the waitlist. The time is not held." : "Booking saved.",
    );
    if (result.ok) setName("");
  }

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-4">
      <PageIntro title="New Walk-in" description="The whole visit is checked against the shift, breaks, leave, other bookings, live sessions, and the cleaning buffer." />
      <form className="flex flex-col gap-4" onSubmit={save}>
        <label className="text-sm font-medium">
          Guest name
          <input className="pos-input mt-1" value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" />
        </label>
        <label className="text-sm font-medium">
          Service
          <select className="pos-input mt-1" value={serviceId} onChange={(event) => setServiceId(event.target.value)}>
            {services.map((service) => (
              <option key={service.id} value={service.id}>
                {service.name}
                {service.sample ? " (sample)" : ""} · {service.durationMinutes} min
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm font-medium">
          Therapist
          <select className="pos-input mt-1" value={therapistId} onChange={(event) => setTherapistId(event.target.value)}>
            <option value="">Choose a therapist</option>
            {therapists.map((person) => (
              <option key={person.id} value={person.id}>
                {person.name} — {therapistStatusLabel[person.status]}
                {person.statusReason ? ` (${person.statusReason})` : ""}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm font-medium">
          Room or bed
          <select className="pos-input mt-1" value={roomId} onChange={(event) => setRoomId(event.target.value)}>
            <option value="">No room yet</option>
            {rooms.map((room) => (
              <option key={room.id} value={room.id}>
                {room.name} · {roomStatusLabel[room.status]}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm font-medium">
          Requested time
          <input className="pos-input mt-1" type="datetime-local" value={time} onChange={(event) => setTime(event.target.value)} />
        </label>
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input type="checkbox" checked={waitlist} onChange={(event) => setWaitlist(event.target.checked)} />
          Waitlist only. Do not hold the time.
        </label>
        <Feedback error={error} notice={notice} alternatives={alternatives} />
        <PosButton type="submit">Save walk-in</PosButton>
      </form>
    </div>
  );
}

export function BookingsScreen() {
  usePageTitle("Today's Bookings");
  const { db, branch, act, apply, error, notice, alternatives } = useFeedback();
  const [day, setDay] = useState(() => manilaDateKey(new Date()));
  const [moveTo, setMoveTo] = useState("");
  if (!db || !branch) return null;
  const rows = db.bookings.filter((booking) => booking.branchId === branch.id && manilaDateKey(new Date(booking.startsAt)) === day);
  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <PageIntro title="Calendar" description="Bookings for the Manila day you pick. Cancelled and no-show rows release the therapist and the room." />
      <label className="text-sm font-medium">
        Day
        <input className="pos-input mt-1 max-w-xs" type="date" value={day} onChange={(event) => setDay(event.target.value)} />
      </label>
      <Feedback error={error} notice={notice} alternatives={alternatives} />
      {rows.length === 0 ? (
        <EmptyState title="No bookings" message="Nothing is on the book for this day." />
      ) : (
        <ul className="flex flex-col gap-3">
          {rows.map((booking) => (
            <li key={booking.id} className="break-words rounded-xl border border-line p-3 text-sm">
              <p className="font-semibold">
                {formatManilaTime(new Date(booking.startsAt))}–{formatManilaTime(new Date(booking.endsAt))} · {bookingStatusLabel[booking.status]}
              </p>
              <p>{serviceById(db, booking.serviceId)?.name}</p>
              <p className="text-muted">
                {therapistById(db, booking.therapistId)?.name} · {customerById(db, booking.customerId)?.name}
                {booking.needsReassignment ? " · Needs reassignment" : ""}
              </p>
              {booking.status === "booked" || booking.status === "checked_in" ? (
                <div className="mt-3 flex flex-wrap gap-2">
                  <PosButton onClick={() => apply(act("checkIn", { bookingId: booking.id }, (database, actor) => checkIn(database, actor, booking.id)), "Checked in.")}>Check in</PosButton>
                  <PosButton onClick={() => apply(act("startSession", { bookingId: booking.id }, (database, actor) => startSession(database, actor, booking.id)), "Session started.")}>Start</PosButton>
                  <PosButton variant="secondary" onClick={() => apply(act("cancelBooking", { bookingId: booking.id }, (database, actor) => cancelBooking(database, actor, booking.id)), "Cancelled. The time is free.")}>
                    Cancel
                  </PosButton>
                  <PosButton variant="secondary" onClick={() => apply(act("markNoShow", { bookingId: booking.id }, (database, actor) => markNoShow(database, actor, booking.id)), "Marked no-show.")}>
                    No-show
                  </PosButton>
                  <PosButton variant="ghost" onClick={() => apply(act("moveToWaitlist", { bookingId: booking.id }, (database, actor) => moveToWaitlist(database, actor, booking.id)), "Moved to the waitlist.")}>
                    Waitlist
                  </PosButton>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      <form
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          const booking = rows.find((item) => item.status === "booked" || item.status === "checked_in" || item.status === "waitlist");
          const starts = fromManilaLocalInput(moveTo);
          if (!booking || !starts) return;
          apply(act("rescheduleBooking", { bookingId: booking.id, startsAt: starts.toISOString() }, (database, actor) => rescheduleBooking(database, actor, { bookingId: booking.id, startsAt: starts.toISOString() })), "Rescheduled.");
        }}
      >
        <label className="text-sm font-medium">
          Move the first open booking to
          <input className="pos-input mt-1" type="datetime-local" value={moveTo} onChange={(event) => setMoveTo(event.target.value)} />
        </label>
        <PosButton type="submit" variant="secondary">
          Reschedule
        </PosButton>
      </form>
    </div>
  );
}

export function BoardScreen() {
  usePageTitle("Therapist Board");
  const { db, branch, act, live, apply, error, notice, alternatives, setError, setNotice } = useFeedback();
  const [name, setName] = useState("");
  const [skills, setSkills] = useState("Traditional Massage");
  const [photo, setPhoto] = useState<string | null>(null);
  const now = useMemo(() => new Date(), []);
  if (!db || !branch) return null;
  const people = db.therapists.filter((person) => person.branchId === branch.id);

  function readPhoto(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Choose an image.");
      return;
    }
    if (file.size > 250_000) {
      setError("Use an image under 250 KB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setPhoto(String(reader.result));
    reader.readAsDataURL(file);
  }

  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <PageIntro title="Therapist Board" description="Status is written out. A manual unavailable mark keeps existing bookings and flags them for reassignment." />
      <Feedback error={error} notice={notice} alternatives={alternatives} />
      <ul className="grid gap-3 sm:grid-cols-2">
        {people.map((person) => {
          const free = earliestFreeAt(db, person.id, branch.id, now, 60);
          return (
            <li key={person.id} className="flex flex-col gap-2 rounded-xl border border-line p-3">
              <div className="flex gap-3">
                <TherapistAvatar name={person.name} photoUrl={person.photoUrl} />
                <div className="min-w-0">
                  <p className="break-words font-semibold">{person.name}</p>
                  <p className="text-sm">{therapistStatusLabel[person.status]}{person.archived ? " · Archived" : ""}</p>
                  {person.statusReason ? <p className="break-words text-sm text-muted">{person.statusReason}</p> : null}
                  <p className="break-words text-sm text-muted">{person.roomName ?? "No room assigned"}</p>
                  <p className="text-sm text-muted">{person.nextBookingAt ? `Next ${formatManilaTime(new Date(person.nextBookingAt))}` : "No upcoming booking"}</p>
                  <p className="text-sm text-muted">{free ? `Earliest free ${formatManilaTime(new Date(free))}` : "No free hour in the next 12 hours"}</p>
                </div>
              </div>
              <label className="text-sm">
                Replace photo
                <input className="mt-1 block text-sm" type="file" accept="image/*" onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (!file) return;
                  if (file.size > 250_000) {
                    setError("Use an image under 250 KB.");
                    return;
                  }
                  if (live) {
                    const form = new FormData();
                    form.set("therapistId", person.id);
                    form.set("file", file);
                    void fetch("/api/pos/photo", { method: "POST", body: form }).then(async (response) => {
                      const body = (await response.json()) as { ok: boolean; error?: string };
                      if (!response.ok || !body.ok) setError(body.error ?? "The photo was not saved.");
                      else {
                        setNotice("Photo replaced.");
                        window.location.reload();
                      }
                    });
                    return;
                  }
                  const reader = new FileReader();
                  reader.onload = () => {
                    apply(
                      act("saveTherapist", {
                        id: person.id,
                        branchId: branch.id,
                        name: person.name,
                        skills: person.skills,
                        photoUrl: String(reader.result),
                      }, (database, actor) =>
                        saveTherapist(database, actor, {
                          id: person.id,
                          branchId: branch.id,
                          name: person.name,
                          skills: person.skills,
                          photoUrl: String(reader.result),
                        }),
                      ),
                      "Photo replaced.",
                    );
                  };
                  reader.readAsDataURL(file);
                }} />
              </label>
              <div className="flex flex-wrap gap-2">
                <PosButton variant="secondary" onClick={() => apply(act("saveTherapist", { id: person.id, branchId: branch.id, name: person.name, skills: person.skills, photoUrl: null }, (database, actor) => saveTherapist(database, actor, { id: person.id, branchId: branch.id, name: person.name, skills: person.skills, photoUrl: null })), "Photo removed.")}>
                  Remove photo
                </PosButton>
                <PosButton variant="secondary" onClick={() => apply(act("setUnavailable", { therapistId: person.id, reason: "Unavailable on the floor" }, (database, actor) => setUnavailable(database, actor, { therapistId: person.id, reason: "Unavailable on the floor" })), "Marked unavailable.")}>
                  Unavailable
                </PosButton>
                <PosButton variant="ghost" onClick={() => apply(act("clearUnavailable", { therapistId: person.id }, (database, actor) => clearUnavailable(database, actor, person.id)), "Unavailable mark cleared.")}>
                  Clear
                </PosButton>
                <PosButton variant="danger" onClick={() => apply(act("archiveTherapist", { therapistId: person.id }, (database, actor) => archiveTherapist(database, actor, person.id)), "Archived. Bookings were kept.")}>
                  Archive
                </PosButton>
              </div>
            </li>
          );
        })}
      </ul>
      <form
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          void apply(
            act("saveTherapist", { branchId: branch.id, name, skills: skills.split(","), photoUrl: photo }, (database, actor) =>
              saveTherapist(database, actor, { branchId: branch.id, name, skills: skills.split(","), photoUrl: photo }),
            ),
            "Therapist added.",
          ).then((result) => {
            if (result.ok) {
              setName("");
              setPhoto(null);
            }
          });
        }}
      >
        <Panel title="Add a therapist">
          <div className="flex flex-col gap-3">
            <label className="text-sm font-medium">
              Name
              <input className="pos-input mt-1" value={name} onChange={(event) => setName(event.target.value)} />
            </label>
            <label className="text-sm font-medium">
              Skills, separated by commas
              <input className="pos-input mt-1" value={skills} onChange={(event) => setSkills(event.target.value)} />
            </label>
            <label className="text-sm font-medium">
              Photo
              <input className="mt-1 block w-full text-sm" type="file" accept="image/*" onChange={(event) => readPhoto(event.target.files?.[0])} />
            </label>
            <PosButton type="submit">Save therapist</PosButton>
          </div>
        </Panel>
      </form>
    </div>
  );
}

export function RoomsScreen() {
  usePageTitle("Rooms/Beds");
  const { db, branch, act, apply, error, notice, alternatives } = useFeedback();
  if (!db || !branch) return null;
  const rooms = db.rooms.filter((room) => room.branchId === branch.id);
  return (
    <div className="max-w-3xl">
      <PageIntro title="Rooms/Beds" description="A room stays occupied during the session and cleaning until someone marks it ready." />
      <Feedback error={error} notice={notice} alternatives={alternatives} />
      <ul className="mt-4 flex flex-col gap-3">
        {rooms.map((room) => (
          <li key={room.id} className="rounded-xl border border-line p-3 text-sm">
            <p className="font-semibold">
              {room.name} · {room.kind === "bed" ? "Bed" : "Room"}
            </p>
            <p>{roomStatusLabel[room.status]}</p>
            {room.status === "cleaning" ? (
              <PosButton className="mt-3" onClick={() => apply(act("markRoomReady", { roomId: room.id }, (database, actor) => markRoomReady(database, actor, room.id)), `${room.name} is ready.`)}>
                Mark ready
              </PosButton>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function SessionsScreen() {
  usePageTitle("Active Sessions");
  const { db, branch, act, apply, error, notice, alternatives } = useFeedback();
  const [now] = useState(() => new Date());
  const [therapistId, setTherapistId] = useState("");
  if (!db || !branch) return null;
  const rows = db.sessions.filter((session) => session.branchId === branch.id);
  const people = db.therapists.filter((person) => person.branchId === branch.id && !person.archived);
  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <PageIntro title="Active Sessions" description="The clock comes from the stored start and end. Service status stays separate from payment. A finished unpaid service leaves the therapist free and waits at checkout." />
      <Feedback error={error} notice={notice} alternatives={alternatives} />
      {rows.length === 0 ? (
        <EmptyState title="No sessions" message="Start one from today's bookings." />
      ) : (
        <ul className="flex flex-col gap-3">
          {rows.map((session) => {
            const clock = clockLabel(session, now);
            return (
              <li key={session.id} className="rounded-xl border border-line p-3 text-sm">
                <p className="font-semibold">
                  {sessionStatusLabel[session.status]} · {paymentStatusLabel[session.paymentStatus]}
                  {clock ? ` · ${clock}` : ""}
                </p>
                <p>{serviceById(db, session.serviceId)?.name}</p>
                <p className="text-muted">
                  {therapistById(db, session.therapistId)?.name} · {roomById(db, session.roomId)?.name ?? "No room"} · Guest
                </p>
                <p className="text-muted">
                  {formatManilaTime(new Date(session.startedAt))} – {formatManilaTime(new Date(session.endsAt))}
                </p>
                {session.status === "in_session" ? (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <PosButton
                      onClick={() =>
                        apply(act("extendSession", { sessionId: session.id, extraMinutes: 15 }, (database, actor) => extendSession(database, actor, session.id, 15)), "Added 15 minutes after a conflict check.")
                      }
                    >
                      Extend 15 min
                    </PosButton>
                    <PosButton onClick={() => apply(act("finishSession", { sessionId: session.id }, (database, actor) => finishSession(database, actor, { sessionId: session.id })), "Finished. Supplies posted once.")}>
                      Finish
                    </PosButton>
                    <PosButton
                      variant="secondary"
                      onClick={() =>
                        apply(
                          act("finishSession", {
                            sessionId: session.id,
                            interrupted: true,
                            actualUse: session.recipe.map((line) => ({ ...line, quantity: Math.max(0, line.quantity - 5) })),
                          }, (database, actor) =>
                            finishSession(database, actor, {
                              sessionId: session.id,
                              interrupted: true,
                              actualUse: session.recipe.map((line) => ({ ...line, quantity: Math.max(0, line.quantity - 5) })),
                            }),
                          ),
                          "Finished with the actual supply use.",
                        )
                      }
                    >
                      Finish interrupted
                    </PosButton>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
      <form
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          const live = rows.find((session) => session.status === "in_session");
          if (!live || !therapistId) return;
          apply(act("reassignSession", { sessionId: live.id, therapistId }, (database, actor) => reassignSession(database, actor, live.id, therapistId)), "Session reassigned.");
        }}
      >
        <label className="text-sm font-medium">
          Reassign the live session to
          <select className="pos-input mt-1" value={therapistId} onChange={(event) => setTherapistId(event.target.value)}>
            <option value="">Choose a therapist</option>
            {people.map((person) => (
              <option key={person.id} value={person.id}>
                {person.name} · {therapistStatusLabel[person.status]}
              </option>
            ))}
          </select>
        </label>
        <PosButton type="submit" variant="secondary">
          Reassign
        </PosButton>
      </form>
    </div>
  );
}

export function CheckoutScreen() {
  usePageTitle("Checkout");
  const { db, branch, addToCart, setCartQty, act, checkoutLocked, apply, error, notice, alternatives } = useFeedback();
  const [operationId, setOperationId] = useState(() => crypto.randomUUID());
  const [method, setMethod] = useState<PaymentMethod>("gcash");
  const [discount, setDiscount] = useState("");
  const [tendered, setTendered] = useState("");
  const [reference, setReference] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [receipt, setReceipt] = useState<{ no: string; change: number; method: PaymentMethod } | null>(null);
  if (!db || !branch) return null;
  const lines = cartView(db, branch.id);
  const unpaid = db.sessions.filter((session) => session.branchId === branch.id && session.status === "finished" && session.paymentStatus === "unpaid");
  const selected = picked.length > 0 ? picked : unpaid.map((session) => session.id);
  const sessionTotal = unpaid.filter((session) => selected.includes(session.id)).reduce((sum, session) => sum + (session.priceCentavos ?? 0), 0);
  const retail = lines.filter((line) => line.kind === "product" && line.price !== null);
  const retailTotal = retail.reduce((sum, line) => sum + (line.price ?? 0) * line.quantity, 0);
  const discountCentavos = pesos(discount);
  const due = sessionTotal + retailTotal - (discountCentavos ?? 0);
  const count = unpaid.length + retail.reduce((sum, line) => sum + line.quantity, 0);

  async function pay(event: React.FormEvent) {
    event.preventDefault();
    if (discountCentavos === null || due < 0) return;
    if (checkoutLocked) return;
    const cash = method === "cash" ? pesos(tendered) : null;
    const payload = {
      operationId,
      branchId: branch!.id,
      sessionIds: selected,
      productLines: retail.map((line) => ({ productId: line.itemId, quantity: line.quantity })),
      addonIds: lines.filter((line) => line.kind === "service").map((line) => line.itemId).filter((id) => db?.services.find((service) => service.id === id)?.kind === "addon"),
      discountCentavos,
      method,
      tenderedCentavos: cash,
      reference,
      confirm,
    };
    const result = await apply(
      act<{ receiptNo: string; changeCentavos: number }>("takePayment", payload, (database, actor) => takePayment(database, actor, payload)),
      "Payment recorded.",
    );
    if (result.ok) {
      setReceipt({ no: result.data.receiptNo, change: result.data.changeCentavos, method });
      setOperationId(crypto.randomUUID());
      setConfirm(false);
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4">
      <PageIntro title="Checkout" description="Services are paid after they finish. Retail stock is deducted here. Service supplies are not deducted again." />
      <div className="flex flex-col gap-4 md:grid md:grid-cols-[minmax(0,1fr)_min(22rem,100%)] md:items-start">
        <div className="flex flex-col gap-4">
          <Panel title="Finished, unpaid services">
            {unpaid.length === 0 ? (
              <p className="text-sm">No finished service is waiting for payment.</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {unpaid.map((session) => (
                  <li key={session.id}>
                    <label className="flex min-h-11 items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={selected.includes(session.id)}
                        onChange={(event) => {
                          const base = picked.length > 0 ? picked : unpaid.map((item) => item.id);
                          setPicked(event.target.checked ? [...new Set([...base, session.id])] : base.filter((id) => id !== session.id));
                        }}
                      />
                      <span>
                        {serviceById(db, session.serviceId)?.name} · {session.priceCentavos === null ? "Price not published" : formatCentavos(session.priceCentavos)} · Unpaid
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          <Panel title="Retail and add-ons">
            <ul className="flex flex-col gap-3">
              {db.products.filter((product) => product.kind === "retail" && product.active).map((product) => (
                <li key={product.id} className="flex items-center justify-between gap-3 border-b border-line pb-3 last:border-0">
                  <div>
                    <p className="font-semibold">{product.name} <SampleBadge /></p>
                    <p className="text-sm text-muted">{product.priceCentavos === null ? "No price" : formatCentavos(product.priceCentavos)}</p>
                  </div>
                  <PosButton onClick={() => addToCart(branch.id, product.id, "product")}>Add</PosButton>
                </li>
              ))}
              {db.services.filter((service) => service.kind === "addon" && service.active).map((service) => (
                <li key={service.id} className="flex items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold">{service.name} <SampleBadge /></p>
                    <p className="text-sm text-muted">{service.priceCentavos === null ? "No price" : formatCentavos(service.priceCentavos)}</p>
                  </div>
                  <PosButton onClick={() => addToCart(branch.id, service.id, "service")}>Add</PosButton>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
        <Panel title="Ticket" className="mt-4 lg:sticky lg:top-28 lg:mt-0 lg:self-start">
          <form id="cart" className="flex flex-col gap-3" onSubmit={pay}>
            {retail.length === 0 ? <p className="text-sm text-muted">No retail lines.</p> : null}
            {retail.map((line) => (
              <div key={line.id} className="flex items-center justify-between gap-2 text-sm">
                <span className="font-semibold">{line.name}</span>
                <span className="flex items-center gap-2">
                  <PosButton variant="secondary" aria-label={`Decrease ${line.name}`} onClick={() => setCartQty(line.id, line.quantity - 1)}>-</PosButton>
                  {line.quantity}
                  <PosButton variant="secondary" aria-label={`Increase ${line.name}`} onClick={() => setCartQty(line.id, line.quantity + 1)}>+</PosButton>
                </span>
              </div>
            ))}
            <label className="text-sm font-medium">
              Discount in pesos
              <input className="pos-input mt-1" inputMode="decimal" value={discount} onChange={(event) => setDiscount(event.target.value)} placeholder="0.00" />
            </label>
            <label className="text-sm font-medium">
              Method
              <select className="pos-input mt-1" value={method} onChange={(event) => setMethod(event.target.value as PaymentMethod)}>
                <option value="cash">Cash</option>
                <option value="gcash">GCash</option>
                <option value="maya">Maya</option>
                <option value="card">Card</option>
              </select>
            </label>
            {method === "cash" ? (
              <label className="text-sm font-medium">
                Cash tendered
                <input className="pos-input mt-1" inputMode="decimal" value={tendered} onChange={(event) => setTendered(event.target.value)} />
              </label>
            ) : (
              <label className="text-sm font-medium">
                Reference
                <input className="pos-input mt-1" value={reference} onChange={(event) => setReference(event.target.value)} />
              </label>
            )}
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input type="checkbox" checked={confirm} onChange={(event) => setConfirm(event.target.checked)} />
              I confirm this payment. A second click will not create another receipt.
            </label>
            <p className="text-sm" data-testid="cart-total">
              <span className="font-semibold">{discountCentavos === null || due < 0 ? "Check the discount" : formatCentavos(Math.max(due, 0))}</span>
              <span className="text-muted"> · {count === 0 ? "Nothing to charge" : "Due now"}</span>
            </p>
            <Feedback error={error} notice={notice} alternatives={alternatives} />
            {checkoutLocked ? (
              <p role="alert" className="text-sm font-semibold text-magenta">
                Checkout is paused until the last confirmed records reload.
              </p>
            ) : null}
            <PosButton type="submit" disabled={checkoutLocked}>Take payment</PosButton>
          </form>
          {receipt ? (
            <div className="pos-receipt mt-4 border-t border-line pt-3 text-sm">
              <p className="font-semibold">Receipt {receipt.no}</p>
              <p>{branch.name}</p>
              <p>{receipt.method === "cash" ? `Change ${formatCentavos(receipt.change)}` : "No cash in the drawer"}</p>
              <PosButton className="mt-3" variant="secondary" onClick={() => window.print()}>
                Print receipt
              </PosButton>
            </div>
          ) : null}
        </Panel>
      </div>
      <div className="pos-cart-sticky border-t border-line bg-white px-4 py-3 lg:hidden">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
          <p className="font-semibold">{discountCentavos === null ? "—" : formatCentavos(Math.max(due, 0))}</p>
          <a href="#cart" className="inline-flex min-h-11 items-center rounded-lg bg-violet px-4 text-sm font-semibold text-white">
            View ticket
          </a>
        </div>
      </div>
    </div>
  );
}

function cartView(db: PosDatabase, branchId: string) {
  return db.carts
    .filter((line) => line.branchId === branchId)
    .map((line) => {
      const service = line.kind === "service" ? serviceById(db, line.itemId) : null;
      const product = line.kind === "product" ? productById(db, line.itemId) : null;
      return { ...line, name: service?.name ?? product?.name ?? "Item", price: service?.priceCentavos ?? product?.priceCentavos ?? null };
    });
}

export function CustomersScreen() {
  usePageTitle("Customers");
  const { db, act, apply, error, notice, alternatives } = useFeedback();
  if (!db) return null;
  return (
    <div className="max-w-3xl">
      <PageIntro title="Customers" description="SMS consent is stored with the guest. Sending stays off." />
      <Feedback error={error} notice={notice} alternatives={alternatives} />
      <ul className="mt-4 flex flex-col gap-3">
        {db.customers.map((customer) => (
          <li key={customer.id} className="rounded-xl border border-line p-3 text-sm">
            <p className="font-semibold">
              {customer.name} {customer.guest ? "· Guest" : "· Returning"}
            </p>
            <p className="text-muted">
              {customer.phone} · Consent {customer.smsConsent}
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              <PosButton variant="secondary" onClick={() => apply(act("setCustomerConsent", { customerId: customer.id, consent: "granted" }, (database, actor) => setCustomerConsent(database, actor, { customerId: customer.id, consent: "granted" })), "Consent granted.")}>
                Consent granted
              </PosButton>
              <PosButton variant="ghost" onClick={() => apply(act("setCustomerConsent", { customerId: customer.id, consent: "denied" }, (database, actor) => setCustomerConsent(database, actor, { customerId: customer.id, consent: "denied" })), "Consent denied.")}>
                Consent denied
              </PosButton>
              <PosButton
                variant="ghost"
                onClick={() =>
                  apply(
                    act(
                      "queueSmsPreview",
                      {
                        branchId: db.branches[0]?.id ?? "",
                        customerId: customer.id,
                        templateId: db.smsTemplates[0]?.id ?? "",
                      },
                      (database, actor) =>
                        queueSmsPreview(database, actor, {
                          branchId: actor.branchId ?? database.branches[0].id,
                          customerId: customer.id,
                          templateId: database.smsTemplates[0]?.id ?? "",
                        }),
                    ),
                    "Preview queued. Nothing was sent.",
                  )
                }
              >
                Queue reminder preview
              </PosButton>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function SalesHistoryScreen() {
  usePageTitle("Sales History");
  const { db, branch } = usePos();
  const [query, setQuery] = useState("");
  if (!db || !branch) return null;
  const needle = query.trim().toLowerCase();
  const rows = db.payments.filter((payment) => {
    if (payment.branchId !== branch.id) return false;
    if (!needle) return true;
    return `${payment.receiptNo} ${payment.serviceLabel} ${payment.reference ?? ""}`.toLowerCase().includes(needle);
  });
  return (
    <div className="max-w-3xl">
      <PageIntro title="Sales History" description={`Searchable receipts for ${branch.name}.`} />
      <label className="mt-4 block text-sm font-medium">
        Search
        <input className="pos-input mt-1" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Receipt, service, or reference" />
      </label>
      {rows.length === 0 ? (
        <EmptyState title="No receipts" message="Nothing matches this search." />
      ) : (
        <ul className="mt-4 flex flex-col gap-3">
          {rows.map((payment) => (
            <li key={payment.id} className="break-words rounded-xl border border-line p-3 text-sm">
              <p className="font-semibold">
                {payment.receiptNo} · {formatCentavos(payment.amountCentavos)} · {payment.status === "paid" ? "Paid" : payment.status === "void" ? "Void" : "Unpaid"}
              </p>
              <p>{payment.serviceLabel}</p>
              <p className="text-muted">
                {payment.method} {payment.reference ? `· ${payment.reference}` : ""} · {formatManilaDateTime(new Date(payment.paidAt))}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function StockScreen() {
  usePageTitle("Stock");
  const { db, branch, act, apply, error, notice, alternatives } = useFeedback();
  const [productId, setProductId] = useState("sample-oil");
  const [quantity, setQuantity] = useState("1");
  const [reason, setReason] = useState("");
  const [destination, setDestination] = useState("");
  if (!db || !branch) return null;
  const levels = db.stock.filter((item) => item.branchId === branch.id);
  const transit = db.transfers.filter((transfer) => transfer.status === "in_transit" && (transfer.fromBranchId === branch.id || transfer.toBranchId === branch.id));
  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <PageIntro title="Stock" description="Counts use the product unit. In-transit stock is separate from on hand. Bay stays unavailable until a count is recorded." />
      <Feedback error={error} notice={notice} alternatives={alternatives} />
      {branch.stockSnapshot === "unavailable" ? (
        <EmptyState title="Stock count unavailable" message="This branch does not have a completed count. Unavailable is different from zero on hand." />
      ) : (
        <ul className="flex flex-col gap-3">
          {levels.map((item) => {
            const low = item.onHand !== null && item.onHand <= item.threshold;
            return (
              <li key={item.id} className="rounded-xl border border-line p-3 text-sm">
                <p className="font-semibold">{productById(db, item.productId)?.name}</p>
                <p>
                  {item.onHand === null ? "Count not available" : `${item.onHand} ${item.unit} on hand`} · {low ? "Low stock" : "Above threshold"}
                </p>
              </li>
            );
          })}
        </ul>
      )}
      {transit.length > 0 ? (
        <Panel title="In transit">
          <ul className="flex flex-col gap-2 text-sm">
            {transit.map((transfer) => (
              <li key={transfer.id}>
                {transfer.quantity} {transfer.unit} · {transfer.status}
              </li>
            ))}
          </ul>
        </Panel>
      ) : (
        <p className="text-sm text-muted">Nothing from this branch is in transit.</p>
      )}
      <form
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
        }}
      >
        <label className="text-sm font-medium">
          Item
          <select className="pos-input mt-1" value={productId} onChange={(event) => setProductId(event.target.value)}>
            {db.products.map((product) => (
              <option key={product.id} value={product.id}>
                {product.name}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm font-medium">
          Quantity
          <input className="pos-input mt-1" inputMode="numeric" value={quantity} onChange={(event) => setQuantity(event.target.value)} />
        </label>
        <label className="text-sm font-medium">
          Reason
          <input className="pos-input mt-1" value={reason} onChange={(event) => setReason(event.target.value)} />
        </label>
        <label className="text-sm font-medium">
          Send to
          <select className="pos-input mt-1" value={destination} onChange={(event) => setDestination(event.target.value)}>
            <option value="">Choose a branch</option>
            {db.branches.filter((item) => item.id !== branch.id).map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
        <div className="flex flex-wrap gap-2">
          <PosButton type="button" onClick={() => apply(act("receiveStock", { branchId: branch.id, productId, quantity: Number(quantity), reason }, (database, actor) => receiveStock(database, actor, { branchId: branch.id, productId, quantity: Number(quantity), reason })), "Stock received.")}>
            Receive
          </PosButton>
          <PosButton type="button" variant="secondary" onClick={() => apply(act("recordWaste", { branchId: branch.id, productId, quantity: Number(quantity), reason }, (database, actor) => recordWaste(database, actor, { branchId: branch.id, productId, quantity: Number(quantity), reason })), "Waste recorded.")}>
            Waste
          </PosButton>
          <PosButton type="button" variant="secondary" onClick={() => apply(act("physicalCount", { branchId: branch.id, productId, counted: Number(quantity) }, (database, actor) => physicalCount(database, actor, { branchId: branch.id, productId, counted: Number(quantity) })), "Count recorded.")}>
            Count
          </PosButton>
          <PosButton
            type="button"
            variant="secondary"
            onClick={() =>
              apply(
                act("dispatchTransfer", { fromBranchId: branch.id, toBranchId: destination, productId, quantity: Number(quantity), reason }, (database, actor) =>
                  dispatchTransfer(database, actor, { fromBranchId: branch.id, toBranchId: destination, productId, quantity: Number(quantity), reason }),
                ),
                "Dispatched. It is in transit until the other branch receives it.",
              )
            }
          >
            Dispatch
          </PosButton>
        </div>
      </form>
    </div>
  );
}

export function ShiftScreen() {
  usePageTitle("My Shift");
  const { db, account, shift, branch, act, apply, error, notice, alternatives } = useFeedback();
  const [floatCash, setFloatCash] = useState("0.00");
  const [expense, setExpense] = useState("");
  const [expenseReason, setExpenseReason] = useState("");
  const [counted, setCounted] = useState("");
  if (!db || !account || !branch) return null;
  const figures = shift ? shiftFigures(db, shift.id) : null;
  return (
    <div className="max-w-xl">
      <PageIntro title="My Shift" description="Cash is the drawer only. GCash, Maya, and card stay out of the counted cash." />
      <Panel>
        <p className="text-sm">
          <span className="font-semibold">{account.displayName}</span> · {branch.name}
        </p>
        <p className="mt-2 text-sm">{shift ? `${shift.label} since ${formatManilaTime(new Date(shift.startedAt))}` : "No open shift"}</p>
        {figures ? (
          <ul className="mt-3 flex flex-col gap-1 text-sm">
            <li>Opening float {formatCentavos(shift?.openingFloatCentavos ?? 0)}</li>
            <li>Cash collections {formatCentavos(figures.cashInCentavos)}</li>
            <li>Cash refunds {formatCentavos(figures.cashRefundCentavos)}</li>
            <li>Approved cash expenses {formatCentavos(figures.expenseCentavos)}</li>
            <li>Expected cash {formatCentavos(figures.expectedCentavos)}</li>
            <li>Digital payments {formatCentavos(figures.digitalCentavos)}</li>
            <li>{figures.varianceCentavos === null ? "Variance waits for the count" : `Variance ${formatCentavos(figures.varianceCentavos)}`}</li>
          </ul>
        ) : null}
        <Feedback error={error} notice={notice} alternatives={alternatives} />
        {shift ? (
          <div className="mt-3 flex flex-col gap-3">
            <label className="text-sm font-medium">
              Opening float
              <input className="pos-input mt-1" value={floatCash} onChange={(event) => setFloatCash(event.target.value)} />
            </label>
            <PosButton
              onClick={() => {
                const amount = pesos(floatCash);
                if (amount === null) return;
                apply(act("setOpeningFloat", { shiftId: shift.id, amountCentavos: amount }, (database, actor) => setOpeningFloat(database, actor, { shiftId: shift.id, amountCentavos: amount })), "Opening float saved.");
              }}
            >
              Save float
            </PosButton>
            <label className="text-sm font-medium">
              Cash expense
              <input className="pos-input mt-1" value={expense} onChange={(event) => setExpense(event.target.value)} placeholder="0.00" />
            </label>
            <label className="text-sm font-medium">
              Expense reason
              <input className="pos-input mt-1" value={expenseReason} onChange={(event) => setExpenseReason(event.target.value)} />
            </label>
            <PosButton
              variant="secondary"
              onClick={() => {
                const amount = pesos(expense);
                if (amount === null) return;
                apply(act("addExpense", { branchId: branch.id, shiftId: shift.id, amountCentavos: amount, reason: expenseReason }, (database, actor) => addExpense(database, actor, { branchId: branch.id, shiftId: shift.id, amountCentavos: amount, reason: expenseReason })), "Expense sent to the owner.");
              }}
            >
              Request expense
            </PosButton>
            <label className="text-sm font-medium">
              Counted cash
              <input className="pos-input mt-1" value={counted} onChange={(event) => setCounted(event.target.value)} />
            </label>
            <PosButton
              variant="danger"
              onClick={() => {
                const amount = pesos(counted);
                if (amount === null) return;
                apply(act("closeShift", { shiftId: shift.id, countedCashCentavos: amount }, (database, actor) => closeShift(database, actor, { shiftId: shift.id, countedCashCentavos: amount })), "Shift closed.");
              }}
            >
              Close shift
            </PosButton>
          </div>
        ) : null}
      </Panel>
    </div>
  );
}

export function MyDayScreen() {
  usePageTitle("My Day");
  const pos = usePos();
  const { db, account, branch, markAttendance, command, run, live: connected } = pos;
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  if (!db || !account) return null;
  const marks = db.attendance.filter((mark) => mark.accountId === account.id);
  const last = [...marks].reverse()[0];
  const state = !last || last.kind === "out" ? "out" : last.kind === "break_start" ? "break" : "in";
  const assignments = db.bookings.filter((booking) => booking.therapistId === account.therapistId);
  const sessions = db.sessions.filter((session) => session.therapistId === account.therapistId);
  const startable = assignments.find((booking) => (booking.status === "booked" || booking.status === "checked_in") && !sessions.some((session) => session.bookingId === booking.id));
  const live = sessions.find((session) => session.status === "in_session");

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <PageIntro eyebrow="Staff" title="My Day" description={branch ? branch.name : "Your branch"} />
      <Panel title="Time">
        <p className="text-sm">{state === "out" ? "Not timed in" : state === "break" ? "On break" : "Timed in"}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {state === "out" ? <PosButton onClick={() => markAttendance("in")}>Time in</PosButton> : null}
          {state === "in" ? (
            <>
              <PosButton onClick={() => markAttendance("break_start")}>Start break</PosButton>
              <PosButton variant="secondary" onClick={() => markAttendance("out")}>Time out</PosButton>
            </>
          ) : null}
          {state === "break" ? <PosButton onClick={() => markAttendance("break_end")}>End break</PosButton> : null}
        </div>
      </Panel>
      <Panel title="Assignments">
        {assignments.length === 0 ? <EmptyState title="No assignments" message="You have no bookings on this profile." /> : (
          <ul className="flex flex-col gap-3 text-sm">
            {assignments.map((booking) => (
              <li key={booking.id}>
                <p className="font-semibold">
                  {formatManilaTime(new Date(booking.startsAt))} · {serviceById(db, booking.serviceId)?.name}
                </p>
                <p className="text-muted">Guest · {bookingStatusLabel[booking.status]}</p>
              </li>
            ))}
          </ul>
        )}
        {startable ? (
          <PosButton
            className="mt-3"
            onClick={() => {
              void (connected ? command("startSession", { bookingId: startable.id }) : Promise.resolve(run((database, actor) => startSession(database, actor, startable.id)))).then((result) => {
                if (result.ok) setNotice("Session started.");
                else setError(result.error);
              });
            }}
          >
            Start session
          </PosButton>
        ) : (
          <p className="mt-3 text-sm text-muted">No assignment is waiting to start.</p>
        )}
      </Panel>
      <Panel title="Sessions">
        {sessions.length === 0 ? <p className="text-sm">No session is assigned to you.</p> : (
          <ul className="flex flex-col gap-3 text-sm">
            {sessions.map((session) => (
              <li key={session.id}>
                <p className="font-semibold">{serviceById(db, session.serviceId)?.name}</p>
                <p>
                  <StatusText>
                    {sessionStatusLabel[session.status]} · Guest · {roomById(db, session.roomId)?.name ?? "No room"}
                  </StatusText>
                </p>
              </li>
            ))}
          </ul>
        )}
        {live ? (
          <PosButton
            className="mt-3"
            onClick={() => {
              void (connected ? command("finishSession", { sessionId: live.id }) : Promise.resolve(run((database, actor) => finishSession(database, actor, { sessionId: live.id })))).then((result) => {
                if (result.ok) setNotice("Session finished.");
                else setError(result.error);
              });
            }}
          >
            Finish session
          </PosButton>
        ) : null}
        {error ? <p className="mt-2 text-sm font-semibold text-magenta">{error}</p> : null}
        {notice ? <p className="mt-2 text-sm">{notice}</p> : null}
      </Panel>
      <p className="text-xs text-muted">Customer phone numbers and sales totals are hidden on My Day. · {formatManilaDateTime(new Date())}</p>
    </div>
  );
}
