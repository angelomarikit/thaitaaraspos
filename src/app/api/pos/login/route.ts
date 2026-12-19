import { NextResponse } from "next/server";
import { homeForRole } from "@/lib/pos/auth";
import { createAnonClient, createServiceClient, createUserClient } from "@/lib/pos/server/clients";
import { serverSupabaseConfigured } from "@/lib/pos/server/env";
import { GENERIC_LOGIN_ERROR } from "@/lib/pos/config";
import { normalizeUsername } from "@/lib/pos/server/session";

const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILURES = 8;

export async function POST(request: Request) {
  if (!serverSupabaseConfigured()) {
    return NextResponse.json({ ok: false, error: "Live accounts are not configured on this server." }, { status: 503 });
  }

  let body: { username?: string; password?: string };
  try {
    body = (await request.json()) as { username?: string; password?: string };
  } catch {
    return NextResponse.json({ ok: false, error: "Enter your username and password." }, { status: 400 });
  }

  const username = normalizeUsername(body.username ?? "");
  const password = body.password ?? "";
  if (!username || !password) {
    return NextResponse.json({ ok: false, error: "Enter your username and password." }, { status: 400 });
  }

  const service = createServiceClient();
  const since = new Date(Date.now() - WINDOW_MS).toISOString();
  const recent = await service
    .from("pos_login_attempts")
    .select("id", { count: "exact", head: true })
    .eq("username", username)
    .eq("succeeded", false)
    .gte("attempted_at", since);
  if ((recent.count ?? 0) >= MAX_FAILURES) {
    return NextResponse.json({ ok: false, error: GENERIC_LOGIN_ERROR }, { status: 429 });
  }

  const identity = await service.from("pos_identity").select("auth_email, username").eq("username", username).maybeSingle();
  const email = identity.data?.auth_email ?? `${username}@pos.invalid`;
  const anon = createAnonClient();
  const signed = await anon.auth.signInWithPassword({ email, password });

  if (signed.error || !signed.data.session || !signed.data.user || !identity.data) {
    await service.from("pos_login_attempts").insert({ username, succeeded: false });
    return NextResponse.json({ ok: false, error: GENERIC_LOGIN_ERROR }, { status: 401 });
  }

  const account = await service
    .from("pos_accounts")
    .select("id, role, active, branch_id")
    .eq("username", username)
    .maybeSingle();
  if (!account.data || !account.data.active) {
    await anon.auth.signOut();
    await service.from("pos_login_attempts").insert({ username, succeeded: false });
    return NextResponse.json(
      { ok: false, error: account.data && !account.data.active ? "This account is inactive. Ask the owner to turn it on." : GENERIC_LOGIN_ERROR },
      { status: 403 },
    );
  }
  if (account.data.role !== "owner" && !account.data.branch_id) {
    await anon.auth.signOut();
    return NextResponse.json({ ok: false, error: GENERIC_LOGIN_ERROR }, { status: 403 });
  }

  const userClient = await createUserClient();
  const stored = await userClient.auth.setSession({
    access_token: signed.data.session.access_token,
    refresh_token: signed.data.session.refresh_token,
  });
  if (stored.error) {
    return NextResponse.json({ ok: false, error: GENERIC_LOGIN_ERROR }, { status: 401 });
  }

  await service.from("pos_login_attempts").insert({ username, succeeded: true });
  return NextResponse.json({
    ok: true,
    accountId: account.data.id,
    home: homeForRole(account.data.role),
  });
}
