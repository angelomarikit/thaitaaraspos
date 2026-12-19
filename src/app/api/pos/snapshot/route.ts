import { NextResponse } from "next/server";
import { serverSupabaseConfigured } from "@/lib/pos/server/env";
import { readServerActor } from "@/lib/pos/server/session";
import { loadLiveSnapshot } from "@/lib/pos/server/snapshot";

export async function GET() {
  if (!serverSupabaseConfigured()) {
    return NextResponse.json({ ok: false, error: "Live data is not configured. Sample data was not loaded." }, { status: 503 });
  }
  const actor = await readServerActor();
  if (!actor) return NextResponse.json({ ok: false, error: "Sign in to load branch records." }, { status: 401 });
  try {
    const db = await loadLiveSnapshot(actor);
    return NextResponse.json({ ok: true, db, syncedAt: new Date().toISOString() });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : "Branch records could not be loaded.";
    return NextResponse.json({ ok: false, error: message }, { status: 502 });
  }
}
