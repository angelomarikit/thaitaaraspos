import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/pos/server/clients";
import { serverSupabaseConfigured } from "@/lib/pos/server/env";
import { provisionInitialAccounts } from "@/lib/pos/server/provision-initial";

export async function POST(request: Request) {
  if (process.env.NODE_ENV === "production") {
    return NextResponse.json({ ok: false, error: "Not available in production." }, { status: 404 });
  }
  if (!serverSupabaseConfigured()) {
    return NextResponse.json({ ok: false, error: "Supabase is not configured on this server." }, { status: 503 });
  }
  const secret = process.env.POS_PROVISION_SECRET;
  if (!secret || request.headers.get("x-pos-provision-secret") !== secret) {
    return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
  }

  let body: { adminPassword?: string; staffPassword?: string };
  try {
    body = (await request.json()) as { adminPassword?: string; staffPassword?: string };
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON body." }, { status: 400 });
  }
  const adminPassword = body.adminPassword ?? "";
  const staffPassword = body.staffPassword ?? "";
  if (!adminPassword || !staffPassword) {
    return NextResponse.json({ ok: false, error: "adminPassword and staffPassword are required." }, { status: 400 });
  }

  try {
    const service = createServiceClient();
    const created = await provisionInitialAccounts(service, adminPassword, staffPassword);
    return NextResponse.json({ ok: true, created });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : "Provisioning failed.";
    return NextResponse.json({ ok: false, error: message }, { status: 502 });
  }
}