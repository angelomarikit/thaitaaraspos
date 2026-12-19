import { NextResponse } from "next/server";
import { homeForRole } from "@/lib/pos/auth";
import { serverSupabaseConfigured } from "@/lib/pos/server/env";
import { readServerActor } from "@/lib/pos/server/session";

export async function GET() {
  if (!serverSupabaseConfigured()) {
    return NextResponse.json({ ok: false, error: "Live accounts are not configured on this server." }, { status: 503 });
  }
  const actor = await readServerActor();
  if (!actor) return NextResponse.json({ ok: false }, { status: 401 });
  return NextResponse.json({
    ok: true,
    account: actor.account,
    home: homeForRole(actor.account.role),
    signedInAt: new Date().toISOString(),
  });
}
