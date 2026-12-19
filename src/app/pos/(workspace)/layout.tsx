"use client";

import { Guard } from "@/components/pos/Guard";
import { PosShell } from "@/components/pos/PosShell";
import { usePos } from "@/components/pos/PosProvider";

function WorkspaceShell({ children }: { children: React.ReactNode }) {
  const { account } = usePos();
  return <PosShell area={account?.role === "staff" ? "staff" : "reception"}>{children}</PosShell>;
}

export default function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  return (
    <Guard allow="branch">
      <WorkspaceShell>{children}</WorkspaceShell>
    </Guard>
  );
}
