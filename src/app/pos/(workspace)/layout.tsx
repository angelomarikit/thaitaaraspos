"use client";

import { Guard } from "@/components/pos/Guard";
import { PosShell } from "@/components/pos/PosShell";

export default function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  return (
    <Guard allow="branch">
      <PosShell area="reception">{children}</PosShell>
    </Guard>
  );
}