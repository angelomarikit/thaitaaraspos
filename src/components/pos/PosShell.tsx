"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Menu, X } from "lucide-react";
import { homeForRole } from "@/lib/pos/auth";
import { roleLabel } from "@/lib/pos/select";
import { usePos } from "@/components/pos/PosProvider";
import { Dialog, Logo, PosButton, cn } from "@/components/pos/ui";

interface NavItem {
  href: string;
  label: string;
  short: string;
  end?: boolean;
}

export const ownerNav: NavItem[] = [
  { href: "/owner", label: "Home", short: "Home", end: true },
  { href: "/owner/sales", label: "Sales & Receipts", short: "Sales" },
  { href: "/owner/inventory", label: "Inventory & Transfers", short: "Stock" },
  { href: "/owner/activity", label: "Activity Log", short: "Activity" },
  { href: "/owner/therapists", label: "Therapists", short: "Therapists" },
  { href: "/owner/catalog", label: "Services & Products", short: "Catalog" },
  { href: "/owner/accounts", label: "Accounts", short: "Accounts" },
  { href: "/owner/reports", label: "Reports", short: "Reports" },
  { href: "/owner/settings", label: "Settings", short: "Settings" },
];

export const ownerMore: NavItem[] = [
  { href: "/owner/more/attendance", label: "Attendance", short: "Attendance" },
  { href: "/owner/more/commissions", label: "Commissions", short: "Commissions" },
  { href: "/owner/more/expenses", label: "Expenses", short: "Expenses" },
  { href: "/owner/more/sms", label: "SMS", short: "SMS" },
];

export const receptionNav: NavItem[] = [
  { href: "/pos", label: "Home", short: "Home", end: true },
  { href: "/pos/walk-in", label: "New Walk-in", short: "Walk-in" },
  { href: "/pos/bookings", label: "Today's Bookings", short: "Bookings" },
  { href: "/pos/board", label: "Therapist Board", short: "Board" },
  { href: "/pos/rooms", label: "Rooms/Beds", short: "Rooms" },
  { href: "/pos/sessions", label: "Active Sessions", short: "Sessions" },
  { href: "/pos/checkout", label: "Checkout", short: "Checkout" },
  { href: "/pos/customers", label: "Customers", short: "Customers" },
  { href: "/pos/sales", label: "Sales History", short: "Sales" },
  { href: "/pos/stock", label: "Stock", short: "Stock" },
  { href: "/pos/shift", label: "My Shift", short: "Shift" },
];

const staffNav: NavItem[] = [{ href: "/pos/my-day", label: "My Day", short: "My Day", end: true }];
const ownerMobile = [ownerNav[0], ownerNav[1], ownerNav[2], ownerNav[3]];
const receptionMobile = [receptionNav[0], receptionNav[2], receptionNav[3], receptionNav[6]];

function isActive(pathname: string, item: NavItem) {
  if (item.end) return pathname === item.href;
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

function NavLinks({
  items,
  more,
  pathname,
  onNavigate,
}: {
  items: NavItem[];
  more?: NavItem[];
  pathname: string;
  onNavigate?: () => void;
}) {
  return (
    <div className="flex flex-col gap-1">
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          aria-current={isActive(pathname, item) ? "page" : undefined}
          onClick={onNavigate}
          className={cn(
            "flex min-h-11 items-center rounded-lg px-3 text-sm font-semibold",
            isActive(pathname, item) ? "bg-violet text-white" : "text-plum hover:bg-soft",
          )}
        >
          {item.label}
        </Link>
      ))}
      {more ? (
        <div className="mt-3">
          <p className="px-3 pb-1 text-xs font-semibold uppercase tracking-wide text-muted">More</p>
          {more.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive(pathname, item) ? "page" : undefined}
              onClick={onNavigate}
              className={cn(
                "flex min-h-11 items-center rounded-lg px-3 text-sm font-semibold",
                isActive(pathname, item) ? "bg-violet text-white" : "text-plum hover:bg-soft",
              )}
            >
              {item.label}
            </Link>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function PosShell({
  area,
  children,
}: {
  area: "owner" | "reception" | "staff";
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { account, branch, shift, signOut, resetDemo, demo, live, syncState, lastSyncAt } = usePos();
  const [drawer, setDrawer] = useState(false);
  const [more, setMore] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [drawerPath, setDrawerPath] = useState(pathname);
  if (drawerPath !== pathname) {
    setDrawerPath(pathname);
    setDrawer(false);
    setMore(false);
  }

  useEffect(() => {
    if (!drawer && !more && !confirmReset) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setDrawer(false);
      setMore(false);
      setConfirmReset(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [confirmReset, drawer, more]);

  const items = area === "owner" ? ownerNav : area === "staff" ? staffNav : receptionNav;
  const moreItems = area === "owner" ? ownerMore : undefined;
  const mobile = area === "owner" ? ownerMobile : area === "reception" ? receptionMobile : [];
  const moreActive =
    area === "owner"
      ? ownerNav.slice(4).some((item) => isActive(pathname, item)) ||
        ownerMore.some((item) => isActive(pathname, item))
      : receptionNav
          .filter((item) => !receptionMobile.some((mobileItem) => mobileItem.href === item.href))
          .some((item) => isActive(pathname, item));

  const branchName = area === "owner" ? "All branches" : (branch?.name ?? "Branch unavailable");
  const home = account ? homeForRole(account.role) : "/pos/login";

  function handleSignOut() {
    void signOut().then(() => router.replace("/pos/login"));
  }

  return (
    <div className="min-h-dvh bg-white text-plum">
      <a
        href="#pos-main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-white focus:px-3 focus:py-2 focus:text-sm focus:font-semibold"
      >
        Skip to content
      </a>
      {demo ? (
        <p data-testid="demo-banner" className="bg-magenta px-3 py-1.5 text-center text-xs font-semibold text-white">
          Demo mode · sample data · Supabase is not connected
        </p>
      ) : live ? (
        <p data-testid="sync-banner" className="bg-soft px-3 py-1.5 text-center text-xs font-semibold text-plum">
          {syncState === "failed"
            ? "Sync failed. Sample data was not loaded."
            : syncState === "stale"
              ? "Data may be stale. Reloading confirmed records."
              : `Last sync ${lastSyncAt ? new Date(lastSyncAt).toLocaleTimeString("en-PH", { timeZone: "Asia/Manila" }) : "pending"}`}
        </p>
      ) : null}
      <div className="lg:grid lg:grid-cols-[17.5rem_minmax(0,1fr)]">
        <aside className="hidden border-r border-line lg:block">
          <div className="sticky top-0 flex h-dvh flex-col px-3 py-4">
            <Link href={home} className="mb-4 flex min-h-11 items-center px-1">
              <Logo className="h-auto w-full" sizes="240px" />
            </Link>
            <nav aria-label="Primary" className="min-h-0 flex-1 overflow-y-auto">
              <NavLinks items={items} more={moreItems} pathname={pathname} />
            </nav>
          </div>
        </aside>
        <div className="min-w-0">
          <header className="sticky top-0 z-30 border-t-[3px] border-t-gold border-b border-line bg-white">
            <div className="flex flex-wrap items-center gap-2 px-4 py-2 md:px-6">
              <button
                type="button"
                className="hidden min-h-11 items-center gap-2 rounded-lg px-3 text-sm font-semibold hover:bg-soft md:inline-flex lg:hidden"
                aria-expanded={drawer}
                onClick={() => setDrawer(true)}
              >
                <Menu className="h-5 w-5" aria-hidden="true" />
                Menu
              </button>
              <Link href={home} className="inline-flex min-h-11 items-center lg:hidden">
                <Logo className="h-14 w-auto max-w-[min(13.5rem,58vw)] sm:h-16 sm:max-w-[15rem]" sizes="240px" />
              </Link>
              <div className="ml-auto flex flex-wrap justify-end gap-2">
                {demo ? (
                  <PosButton variant="secondary" onClick={() => setConfirmReset(true)}>
                    Reset demo
                  </PosButton>
                ) : null}
                <PosButton variant="ghost" onClick={handleSignOut}>
                  Sign out
                </PosButton>
              </div>
            </div>
            <div className="grid gap-0.5 px-4 pb-3 md:px-6" data-testid="session-summary">
              <p className="break-words text-sm font-semibold leading-snug" data-testid="header-branch">
                {branchName}
              </p>
              <p className="break-words text-xs leading-5 text-muted">
                <span data-testid="header-user">{account?.displayName}</span>
                {" · "}
                <span data-testid="header-role">{account ? roleLabel[account.role] : ""}</span>
                {" · "}
                <span data-testid="header-shift">{shift ? shift.label : "No open shift"}</span>
              </p>
            </div>
          </header>
          <main id="pos-main" className="min-w-0 px-4 py-4 pb-[5.75rem] md:px-6 md:pb-8 lg:px-8">{children}</main>
        </div>
      </div>

      {drawer ? (
        <div className="fixed inset-0 z-40 hidden bg-plum/40 md:block lg:hidden" onMouseDown={() => setDrawer(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Navigation"
            className="flex h-full w-[min(20rem,calc(100vw-2rem))] flex-col overflow-y-auto bg-white p-4"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <Logo className="h-auto w-[min(100%,13.5rem)]" sizes="216px" />
              <button type="button" className="inline-flex min-h-11 items-center gap-2 px-3 text-sm font-semibold" onClick={() => setDrawer(false)}>
                <X className="h-5 w-5" aria-hidden="true" />
                Close
              </button>
            </div>
            <nav aria-label="Primary">
              <NavLinks items={items} more={moreItems} pathname={pathname} onNavigate={() => setDrawer(false)} />
            </nav>
          </div>
        </div>
      ) : null}

      {area !== "staff" ? (
        <nav aria-label="Primary" className="pos-bottom-nav fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white md:hidden">
          <ul className="grid grid-cols-5">
            {mobile.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={isActive(pathname, item) ? "page" : undefined}
                  className={cn(
                    "flex min-h-11 flex-col items-center justify-center px-1 py-2 text-[11px] font-semibold leading-tight",
                    isActive(pathname, item) ? "text-violet" : "text-plum",
                  )}
                >
                  {item.short}
                </Link>
              </li>
            ))}
            <li>
              <button
                type="button"
                aria-expanded={more}
                aria-current={moreActive ? "page" : undefined}
                className={cn(
                  "flex min-h-11 w-full flex-col items-center justify-center px-1 py-2 text-[11px] font-semibold",
                  moreActive ? "text-violet" : "text-plum",
                )}
                onClick={() => setMore(true)}
              >
                More
              </button>
            </li>
          </ul>
        </nav>
      ) : (
        <nav aria-label="Primary" className="pos-bottom-nav fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white md:hidden">
          <Link href="/pos/my-day" aria-current="page" className="flex min-h-11 items-center justify-center text-sm font-semibold text-violet">
            My Day
          </Link>
        </nav>
      )}

      <Dialog open={more} title="More" onClose={() => setMore(false)}>
        <nav aria-label="More destinations">
          <NavLinks
            items={
              area === "owner"
                ? [...ownerNav.slice(4), ...ownerMore]
                : receptionNav.filter((item) => !receptionMobile.some((mobileItem) => mobileItem.href === item.href))
            }
            pathname={pathname}
            onNavigate={() => setMore(false)}
          />
        </nav>
      </Dialog>

      <Dialog open={confirmReset} title="Reset demo data?" onClose={() => setConfirmReset(false)}>
        <p className="text-sm text-muted">
          This restores the sample day and clears the cart and time punches saved in this browser. Sample records stay marked as samples.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <PosButton
            variant="danger"
            onClick={() => {
              resetDemo();
              setConfirmReset(false);
            }}
          >
            Reset demo data
          </PosButton>
          <PosButton variant="secondary" onClick={() => setConfirmReset(false)}>
            Cancel
          </PosButton>
        </div>
      </Dialog>
    </div>
  );
}
