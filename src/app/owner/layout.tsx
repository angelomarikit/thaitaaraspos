"use client";

import { DateRangeProvider } from "@/components/pos/DateRangeBar";
import { Guard } from "@/components/pos/Guard";
import { PosShell } from "@/components/pos/PosShell";

export default function OwnerLayout({ children }: { children: React.ReactNode }) {
  return (
    <Guard allow="owner">
      <DateRangeProvider>
        <PosShell area="owner">{children}</PosShell>
      </DateRangeProvider>
    </Guard>
  );
}
