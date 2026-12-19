import { NextResponse } from "next/server";
import { createUserClient } from "@/lib/pos/server/clients";
import { serverSupabaseConfigured } from "@/lib/pos/server/env";

export async function POST() {
  if (!serverSupabaseConfigured()) {
    return NextResponse.json({ ok: true });
  }
  const client = await createUserClient();
  await client.auth.signOut();
  return NextResponse.json({ ok: true });
}
