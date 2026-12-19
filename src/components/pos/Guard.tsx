"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { homeForRole } from "@/lib/pos/auth";
import { usePos } from "@/components/pos/PosProvider";
import { ErrorState, LoadingState } from "@/components/pos/ui";

export function Guard({
  allow,
  children,
}: {
  allow: "owner" | "branch";
  children: React.ReactNode;
}) {
  const { status, error, session, account, db, retry, resetDemo } = usePos();
  const pathname = usePathname();
  const router = useRouter();

  const redirectTo = (() => {
    if (status !== "ready") return null;
    if (!session || !account) return "/pos/login";
    if (allow === "owner" && account.role !== "owner") return homeForRole(account.role);
    if (allow === "branch" && account.role === "owner") return "/owner";
    if (account.role === "staff") {
      const allowed =
        pathname === "/pos/my-day" ||
        pathname === "/pos/bookings" ||
        pathname === "/pos/sessions" ||
        pathname === "/pos/board";
      if (!allowed) return "/pos/my-day";
    }
    if (account.role === "receptionist" && pathname === "/pos/my-day") return "/pos";
    return null;
  })();

  useEffect(() => {
    if (redirectTo) router.replace(redirectTo);
  }, [redirectTo, router]);

  if (status === "loading" && !db) return <LoadingState label="Loading branch records…" />;
  if (status === "error") {
    return <ErrorState message={error ?? "Demo data could not be read."} onRetry={retry} onReset={resetDemo} />;
  }
  if (redirectTo) return <LoadingState label="Opening the right workspace…" />;
  return children;
}
