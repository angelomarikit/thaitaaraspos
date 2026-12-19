"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMemo } from "react";
import {
  BoardScreen,
  BookingsScreen,
  CheckoutScreen,
  CustomersScreen,
  MyDayScreen,
  RoomsScreen,
  SalesHistoryScreen,
  SessionsScreen,
  ShiftScreen,
  StockScreen,
  WalkInScreen,
} from "@/components/pos/branch-screens.lazy";
import { receptionNav } from "@/components/pos/PosShell";
import { usePos } from "@/components/pos/PosProvider";
import { PageIntro, Panel, StatusText, usePageTitle } from "@/components/pos/ui";
import { formatManilaTime } from "@/lib/pos/manila";
import { liveSessions, nextAppointment, serviceById, therapistById, waitSummary } from "@/lib/pos/select";

function ReceptionHome() {
  usePageTitle("Reception");
  const { db, branch } = usePos();
  const now = useMemo(() => new Date(), []);
  if (!db || !branch) return null;
  const next = nextAppointment(db, branch.id, now);
  const wait = waitSummary(db, branch.id);
  const sessions = liveSessions(db, branch.id);
  const actions = receptionNav.filter((item) => item.href !== "/pos");

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-4">
      <PageIntro eyebrow="Reception" title={branch.name} description={branch.address} />
      <div className="grid gap-3 md:grid-cols-3">
        <Panel title="Next appointment">
          {next ? (
            <div className="text-sm">
              <p className="font-semibold">{formatManilaTime(new Date(next.startsAt))}</p>
              <p className="mt-1">{serviceById(db, next.serviceId)?.name}</p>
              <p className="text-muted">{therapistById(db, next.therapistId)?.name}</p>
            </div>
          ) : (
            <p className="text-sm">
              <StatusText>No upcoming appointment</StatusText>
            </p>
          )}
        </Panel>
        <Panel title="Wait time">
          {wait.guests === 0 ? (
            <p className="text-sm">
              <StatusText>No one waiting</StatusText>
            </p>
          ) : (
            <p className="text-sm">
              <StatusText>
                {wait.guests} guest waiting · about {wait.minutes} min
              </StatusText>
            </p>
          )}
        </Panel>
        <Panel title="Current sessions">
          {sessions.length === 0 ? (
            <p className="text-sm">
              <StatusText>No active session</StatusText>
            </p>
          ) : (
            <ul className="flex flex-col gap-2 text-sm">
              {sessions.map((session) => (
                <li key={session.id}>
                  <span className="font-semibold">{therapistById(db, session.therapistId)?.name}</span>
                  <span className="block text-muted">
                    {serviceById(db, session.serviceId)?.name} · until {formatManilaTime(new Date(session.endsAt))}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {actions.map((action) => (
          <Link
            key={action.href}
            href={action.href}
            prefetch={false}
            className="flex min-h-11 items-center justify-center rounded-lg bg-violet px-3 text-center text-sm font-semibold text-white"
          >
            {action.label}
          </Link>
        ))}
      </div>
    </div>
  );
}

function Missing() {
  return (
    <div>
      <h1 className="font-display text-xl font-semibold">Page not found</h1>
      <Link href="/pos" className="mt-4 inline-flex min-h-11 items-center font-semibold text-violet">
        Back to reception home
      </Link>
    </div>
  );
}

export function ReceptionRouter() {
  const pathname = usePathname();
  const slug = pathname.replace(/^\/pos\/?/, "").split("/").filter(Boolean);
  const [head] = slug;
  if (!head) return <ReceptionHome />;
  if (head === "walk-in") return <WalkInScreen />;
  if (head === "bookings") return <BookingsScreen />;
  if (head === "board") return <BoardScreen />;
  if (head === "rooms") return <RoomsScreen />;
  if (head === "sessions") return <SessionsScreen />;
  if (head === "checkout") return <CheckoutScreen />;
  if (head === "customers") return <CustomersScreen />;
  if (head === "sales") return <SalesHistoryScreen />;
  if (head === "stock") return <StockScreen />;
  if (head === "shift") return <ShiftScreen />;
  if (head === "my-day") return <MyDayScreen />;
  return <Missing />;
}

export { MyDayScreen };
