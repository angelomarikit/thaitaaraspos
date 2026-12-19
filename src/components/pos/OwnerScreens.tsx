"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useMemo } from "react";
import { DateRangeBar, useDateRange } from "@/components/pos/DateRangeBar";
import { OwnerAccounts, OwnerCatalog, OwnerInventory, OwnerMore, OwnerReports, OwnerSales } from "@/components/pos/owner-screens.lazy";
import { usePos } from "@/components/pos/PosProvider";
import {
  EmptyState,
  ErrorState,
  LowStockText,
  MoneyText,
  PageIntro,
  Panel,
  PosButton,
  SampleBadge,
  TherapistAvatar,
  usePageTitle,
} from "@/components/pos/ui";
import { formatManilaDateTime } from "@/lib/pos/manila";
import { formatCentavos, formatMethod } from "@/lib/pos/money";
import { posRepository } from "@/lib/pos/repository";
import { rowsMatchOwnerTotal } from "@/lib/pos/reports";
import {
  accountById,
  branchByCode,
  branchById,
  productById,
  therapistStatusLabel,
} from "@/lib/pos/select";
import type { PosDatabase } from "@/lib/pos/types";

function Missing({ href, label }: { href: string; label: string }) {
  return (
    <div className="max-w-lg">
      <h1 className="font-display text-xl font-semibold">Page not found</h1>
      <p className="mt-2 text-sm text-muted">That page is not part of this demo.</p>
      <Link href={href} className="mt-4 inline-flex min-h-11 items-center font-semibold text-violet">
        {label}
      </Link>
    </div>
  );
}

function OwnerHome() {
  usePageTitle("Owner");
  const { db, refresh } = usePos();
  const { range } = useDateRange();
  const report = useMemo(() => (db ? posRepository.reports(db, range) : null), [db, range]);
  if (!db || !report) return null;
  const sum = report.rows.reduce((total, row) => total + row.sales.netCentavos, 0);
  const balanced = rowsMatchOwnerTotal(report) && sum === report.totals.netCentavos;

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <PageIntro
        eyebrow="Owner"
        title="Branch sales"
        description="Sales follow the dates below. Sessions, available therapists, and stock are live. Amounts are sample data."
      />
      <Panel>
        <p className="text-sm text-muted">Net sales</p>
        <p className="mt-1 text-3xl font-semibold leading-none">
          <span data-testid="owner-net" data-centavos={report.totals.netCentavos}>
            {formatCentavos(report.totals.netCentavos)}
          </span>
        </p>
        {report.totals.status === "zero" ? (
          <p className="mt-2 text-sm text-muted">
            {report.totals.paidTickets === 0 ? "No paid sales" : "Net sales are zero"}
          </p>
        ) : null}
        <p className="mt-3 text-xs leading-5 text-muted">
          Collected {formatCentavos(report.totals.netCentavos + report.totals.refundCentavos)} · Discounts{" "}
          {formatCentavos(report.totals.discountCentavos)} · Refunds {formatCentavos(report.totals.refundCentavos)}.
          Unpaid tickets and voids are excluded.
        </p>
      </Panel>
      <DateRangeBar />
      <ul className="flex flex-col gap-3">
        {report.rows.map((row) => (
          <li key={row.branch.id}>
            <Link
              href={`/owner/branches/${row.branch.code}`}
              data-testid="branch-row"
              data-code={row.branch.code}
              data-net={row.sales.netCentavos}
              className="block min-h-11 rounded-xl border border-line bg-white p-4 hover:border-violet"
            >
              <span className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="break-words text-base font-semibold">{row.branch.name}</span>
                <MoneyText sales={row.sales} />
              </span>
              <span className="mt-2 grid gap-1 text-sm text-muted sm:grid-cols-2">
                <span>
                  Paid tickets <span className="font-semibold text-plum">{row.sales.paidTickets}</span>
                </span>
                <span>
                  Active sessions <span className="font-semibold text-plum">{row.activeSessions}</span>
                  <span className="text-muted"> · Live</span>
                </span>
                <span>
                  Available therapists <span className="font-semibold text-plum">{row.availableTherapists}</span>
                </span>
                <LowStockText value={row.lowStock} />
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <p data-testid="branch-sum" data-centavos={sum} className="text-sm">
        {balanced
          ? `Three branches add up to ${formatCentavos(sum)}.`
          : "Branch rows do not add up to the owner total."}
      </p>
      {!balanced ? (
        <p role="alert" className="text-sm font-semibold text-magenta">
          Refresh the demo data. The branch rows should match the total.
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-sm text-muted">
          Last refresh <time dateTime={db.lastRefreshAt}>{formatManilaDateTime(new Date(db.lastRefreshAt))}</time>
        </p>
        <PosButton onClick={refresh}>Refresh</PosButton>
      </div>
    </div>
  );
}

function OwnerBranch({ code }: { code: string }) {
  const router = useRouter();
  const { db } = usePos();
  const { range } = useDateRange();
  const branch = db ? branchByCode(db, code) : null;
  usePageTitle(branch ? branch.name : "Branch");
  const report = useMemo(() => (db ? posRepository.reports(db, range) : null), [db, range]);
  if (!db || !report) return null;
  if (!branch) {
    return (
      <ErrorState
        title="Branch not found"
        message="Only Los Baños, Masapang, and Bay are enabled for POS."
        onRetry={() => router.push("/owner")}
        retryLabel="Back to owner home"
      />
    );
  }
  const row = report.rows.find((item) => item.branch.id === branch.id);
  const payments = db.payments.filter(
    (payment) => payment.branchId === branch.id && new Date(payment.paidAt) >= range.start && new Date(payment.paidAt) < range.end,
  );
  const activity = db.activity.filter((event) => event.branchId === branch.id);

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <PageIntro
        eyebrow={branch.code}
        title={branch.name}
        description={branch.address}
        actions={
          <Link href="/owner" className="inline-flex min-h-11 items-center text-sm font-semibold text-violet">
            All branches
          </Link>
        }
      />
      <DateRangeBar />
      {row ? (
        <Panel title="Sales">
          <MoneyText sales={row.sales} />
          <p className="mt-2 text-sm text-muted">
            Paid tickets {row.sales.paidTickets} · Active sessions {row.activeSessions} · Available therapists{" "}
            {row.availableTherapists} · <LowStockText value={row.lowStock} />
          </p>
        </Panel>
      ) : null}
      <Panel title="Receipts in this period">
        {payments.length === 0 ? (
          <EmptyState title="No receipts" message="No sample payments were posted for this branch in the selected dates." />
        ) : (
          <ul className="flex flex-col gap-3">
            {payments.map((payment) => (
              <li key={payment.id} className="break-words text-sm">
                <span className="font-semibold">{payment.receiptNo}</span> · {formatMethod(payment.method)} ·{" "}
                {formatCentavos(payment.amountCentavos)} · {payment.status === "paid" ? "Paid" : payment.status === "void" ? "Void" : "Unpaid"}
                <span className="mt-1 block text-muted">
                  {payment.serviceLabel} · {formatManilaDateTime(new Date(payment.paidAt))} · <SampleBadge />
                </span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      <StockBlock db={db} branchId={branch.id} />
      <Panel title="Activity">
        {activity.length === 0 ? (
          <EmptyState title="No activity" message="No sample events are stored for this branch." />
        ) : (
          <ActivityList db={db} events={activity} />
        )}
      </Panel>
    </div>
  );
}

function StockBlock({ db, branchId }: { db: PosDatabase; branchId?: string }) {
  const levels = db.stock.filter((item) => !branchId || item.branchId === branchId);
  return (
    <Panel title="Stock">
      <ul className="flex flex-col gap-3">
        {levels.map((item) => {
          const product = productById(db, item.productId);
          const branch = branchById(db, item.branchId);
          const low = item.onHand !== null && item.onHand <= item.threshold;
          return (
            <li key={item.id} className="break-words text-sm">
              <span className="font-semibold">{product?.name}</span>
              {branchId ? null : <span className="text-muted"> · {branch?.name}</span>}
              <span className="mt-1 block text-muted">
                {item.onHand === null ? (
                  <>
                    <span className="font-semibold text-plum">Unavailable</span> · Count not available · {item.unit}
                  </>
                ) : (
                  <>
                    {item.onHand} {item.unit} on hand · threshold {item.threshold}
                    {low ? " · Low stock" : " · Above threshold"}
                  </>
                )}
                {" · "}
                <SampleBadge />
              </span>
            </li>
          );
        })}
      </ul>
      <p className="mt-4 text-sm text-muted">Interbranch transfers are empty. Dispatch and receipt open in the next phase.</p>
    </Panel>
  );
}

function ActivityList({ db, events }: { db: PosDatabase; events: PosDatabase["activity"] }) {
  return (
    <ul className="flex flex-col gap-3">
      {events.map((event) => {
        const actor = accountById(db, event.actorAccountId);
        return (
          <li key={event.id} className="break-words text-sm">
            <span className="font-semibold">{event.action}</span>
            <span className="mt-1 block text-muted">
              {actor?.displayName ?? "Unknown"} · {formatManilaDateTime(new Date(event.at))}
            </span>
            <span className="mt-1 block">{event.detail}</span>
          </li>
        );
      })}
    </ul>
  );
}

function ActivityScreen() {
  usePageTitle("Activity Log");
  const { db } = usePos();
  if (!db) return null;
  return (
    <div className="max-w-3xl">
      <PageIntro title="Activity Log" description="Sample events with the actor and time. Passwords are never written here." />
      <ActivityList db={db} events={db.activity} />
    </div>
  );
}

function TherapistsScreen() {
  usePageTitle("Therapists");
  const { db } = usePos();
  if (!db) return null;
  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <PageIntro
        title="Therapists"
        description="Profiles can exist without a login. Reception edits the people at their own branch."
      />
      <ul className="flex flex-col gap-3">
        {db.therapists.map((person) => {
          const branch = branchById(db, person.branchId);
          return (
            <li key={person.id} className="flex min-h-11 gap-3 rounded-xl border border-line p-3">
              <TherapistAvatar name={person.name} photoUrl={person.photoUrl} />
              <div className="min-w-0">
                <p className="break-words font-semibold">
                  {person.name}{" "}
                  <span className="sr-only">{person.photoUrl ? "Photo on file" : `Initials ${person.name}`}</span>
                </p>
                <p className="break-words text-sm">
                  {therapistStatusLabel[person.status]}
                  {person.statusReason ? ` · ${person.statusReason}` : ""}
                </p>
                <p className="break-words text-sm text-muted">
                  {branch?.name}
                  {person.roomName ? ` · ${person.roomName}` : ""} · {person.accountId ? "Login linked" : "No login"}
                </p>
                <p className="break-words text-sm text-muted">{person.skills.join(", ")}</p>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function SettingsScreen() {
  usePageTitle("Settings");
  const { db, resetDemo, demo, live, lastSyncAt, syncState } = usePos();
  if (!db) return null;
  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <PageIntro title="Settings" description={live ? "Live branch records. Sample data is not a fallback." : "Demo settings only. Supabase stays disconnected."} />
      <Panel title="Connection">
        <p className="text-sm">
          Data source <span className="font-semibold">{live ? "Supabase" : "Local demo"}</span>
        </p>
        <p className="mt-1 text-sm">
          Supabase <span className="font-semibold">{live ? "Connected" : "Not connected"}</span>
        </p>
        {live ? (
          <p className="mt-1 text-sm">
            Sync <span className="font-semibold">{syncState}</span>
            {lastSyncAt ? ` · ${new Date(lastSyncAt).toLocaleString("en-PH", { timeZone: "Asia/Manila" })}` : ""}
          </p>
        ) : null}
        <p className="mt-1 text-sm">
          Time zone <span className="font-semibold">Asia/Manila</span> · Money in centavos, shown as PHP
        </p>
      </Panel>
      <Panel title="Enabled POS branches">
        <ul className="flex flex-col gap-3">
          {db.branches.map((branch) => (
            <li key={branch.id} className="break-words text-sm">
              <span className="font-semibold">
                {branch.code} · {branch.name}
              </span>
              <span className="mt-1 block text-muted">{branch.address}</span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-sm text-muted">Bacoor, Alabang, and Pagsanjan stay on the public website and are not POS branches.</p>
      </Panel>
      {demo ? (
        <Panel title="Demo data">
          <p className="text-sm text-muted">Reset restores the sample day and clears the cart and time punches in this browser.</p>
          <PosButton className="mt-3" variant="danger" onClick={resetDemo}>
            Reset demo data
          </PosButton>
        </Panel>
      ) : null}
    </div>
  );
}

export function OwnerRouter() {
  const pathname = usePathname();
  const slug = pathname.replace(/^\/owner\/?/, "").split("/").filter(Boolean);
  const [head, second] = slug;
  if (!head) return <OwnerHome />;
  if (head === "branches" && second) return <OwnerBranch code={second} />;
  if (head === "sales") return <OwnerSales />;
  if (head === "inventory") return <OwnerInventory />;
  if (head === "activity") return <ActivityScreen />;
  if (head === "therapists") return <TherapistsScreen />;
  if (head === "catalog") return <OwnerCatalog />;
  if (head === "accounts") return <OwnerAccounts />;
  if (head === "reports") return <OwnerReports />;
  if (head === "settings") return <SettingsScreen />;
  if (head === "more" && second && ["attendance", "commissions", "expenses", "sms"].includes(second)) return <OwnerMore section={second} />;
  return <Missing href="/owner" label="Back to owner home" />;
}
