import type { AttendanceMark, Booking, PosDatabase, Session } from "@/lib/pos/types";

export function accountById(db: PosDatabase, id: string | null) {
  if (!id) return null;
  return db.accounts.find((account) => account.id === id) ?? null;
}

export function branchById(db: PosDatabase, id: string | null) {
  if (!id) return null;
  return db.branches.find((branch) => branch.id === id) ?? null;
}

export function branchByCode(db: PosDatabase, code: string) {
  return db.branches.find((branch) => branch.code.toLowerCase() === code.toLowerCase()) ?? null;
}

export function serviceById(db: PosDatabase, id: string) {
  return db.services.find((service) => service.id === id) ?? null;
}

export function productById(db: PosDatabase, id: string) {
  return db.products.find((product) => product.id === id) ?? null;
}

export function therapistById(db: PosDatabase, id: string) {
  return db.therapists.find((person) => person.id === id) ?? null;
}

export function customerById(db: PosDatabase, id: string) {
  return db.customers.find((customer) => customer.id === id) ?? null;
}

export function roomById(db: PosDatabase, id: string | null) {
  if (!id) return null;
  return db.rooms.find((room) => room.id === id) ?? null;
}

export function openShift(db: PosDatabase, accountId: string) {
  return db.shifts.find((shift) => shift.accountId === accountId && shift.status === "open") ?? null;
}

export function nextAppointment(db: PosDatabase, branchId: string, now: Date): Booking | null {
  return (
    db.bookings
      .filter(
        (booking) =>
          booking.branchId === branchId &&
          booking.status === "booked" &&
          new Date(booking.startsAt).getTime() >= now.getTime(),
      )
      .sort((a, b) => a.startsAt.localeCompare(b.startsAt))[0] ?? null
  );
}

export function liveSessions(db: PosDatabase, branchId: string): Session[] {
  return db.sessions.filter(
    (session) => session.branchId === branchId && session.status === "in_session",
  );
}

export function waitSummary(db: PosDatabase, branchId: string): { guests: number; minutes: number | null } {
  const rows = db.queue.filter((entry) => entry.branchId === branchId);
  if (rows.length === 0) return { guests: 0, minutes: null };
  return {
    guests: rows.length,
    minutes: Math.max(...rows.map((entry) => entry.estimatedWaitMinutes)),
  };
}

export function attendanceState(marks: AttendanceMark[], accountId: string): "out" | "in" | "break" {
  const last = [...marks].reverse().find((mark) => mark.accountId === accountId);
  if (!last || last.kind === "out") return "out";
  if (last.kind === "break_start") return "break";
  return "in";
}

export function initials(name: string): string {
  const parts = name.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

import { displayRoleLabel } from "@/lib/pos/roles";
import type { Role } from "@/lib/pos/types";

export const roleLabel: Record<Role, string> = {
  owner: displayRoleLabel("owner"),
  receptionist: displayRoleLabel("receptionist"),
  staff: displayRoleLabel("staff"),
};

export const therapistStatusLabel = {
  available: "Available",
  reserved: "Reserved",
  in_session: "In session",
  on_break: "On break",
  off_duty: "Off duty",
  unavailable: "Unavailable",
} as const;

export const bookingStatusLabel = {
  booked: "Booked",
  checked_in: "Checked in",
  cancelled: "Cancelled",
  no_show: "No-show",
  waitlist: "Waitlist",
} as const;

export const roomStatusLabel = {
  ready: "Ready",
  occupied: "Occupied",
  cleaning: "Cleaning",
} as const;

export const sessionStatusLabel = {
  in_session: "In session",
  finished: "Finished",
} as const;

export const paymentStatusLabel = {
  unpaid: "Unpaid",
  paid: "Paid",
} as const;
