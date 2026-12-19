import { NextResponse } from "next/server";
import { CRITICAL_OPERATIONS, runCommand } from "@/lib/pos/commands";
import { createServiceClient, createUserClient } from "@/lib/pos/server/clients";
import { serverSupabaseConfigured } from "@/lib/pos/server/env";
import { persistOperationalSnapshot } from "@/lib/pos/server/persist";
import { readServerActor } from "@/lib/pos/server/session";
import { loadLiveSnapshot, loadWriterSnapshot } from "@/lib/pos/server/snapshot";

export async function GET(request: Request) {
  if (!serverSupabaseConfigured()) {
    return NextResponse.json({ ok: false, error: "Live data is not configured." }, { status: 503 });
  }
  const actor = await readServerActor();
  if (!actor) return NextResponse.json({ ok: false, error: "Sign in before checking an operation." }, { status: 401 });
  const operationId = new URL(request.url).searchParams.get("operationId")?.trim() ?? "";
  if (!operationId) return NextResponse.json({ ok: false, error: "Missing operation id." }, { status: 400 });
  const service = createServiceClient();
  const stored = await service
    .from("pos_operations")
    .select("result")
    .eq("operation_id", operationId)
    .eq("account_id", actor.account.id)
    .maybeSingle();
  if (stored.data?.result) return NextResponse.json(stored.data.result);
  const payment = await service.from("pos_payments").select("id, receipt_no, change_centavos").eq("operation_id", operationId).maybeSingle();
  if (payment.data) {
    return NextResponse.json({
      ok: true,
      data: {
        paymentId: payment.data.id,
        receiptNo: payment.data.receipt_no,
        changeCentavos: payment.data.change_centavos ?? 0,
      },
    });
  }
  return NextResponse.json({ ok: false, pending: true }, { status: 404 });
}

export async function POST(request: Request) {
  if (!serverSupabaseConfigured()) {
    return NextResponse.json({ ok: false, error: "Live data is not configured. Sample data was not loaded." }, { status: 503 });
  }
  const actor = await readServerActor();
  if (!actor) return NextResponse.json({ ok: false, error: "Sign in before changing records." }, { status: 401 });

  let body: { name?: string; payload?: Record<string, unknown>; operationId?: string; branchId?: string; role?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, error: "The operation could not be read." }, { status: 400 });
  }

  const name = body.name?.trim() ?? "";
  const operationId = body.operationId?.trim() || crypto.randomUUID();
  const payload = body.payload ?? {};
  // Client-supplied role and branch are ignored. The session account is the authority.
  void body.branchId;
  void body.role;

  if (CRITICAL_OPERATIONS.has(name)) {
    const userClient = await createUserClient();
    const rpc = await userClient.rpc("pos_apply_operation", {
      p_operation_id: operationId,
      p_name: name,
      p_payload: payload,
    });
    if (rpc.error) return NextResponse.json({ ok: false, error: rpc.error.message }, { status: 409 });
    const result = rpc.data as { ok?: boolean; error?: string; data?: unknown };
    if (!result?.ok) return NextResponse.json({ ok: false, error: result?.error ?? "The operation was rejected." }, { status: 409 });
    const db = await loadLiveSnapshot(actor);
    return NextResponse.json({ ok: true, data: result.data, db, operationId });
  }

  try {
    const current = await loadWriterSnapshot();
    const applied = runCommand(
      current,
      {
        accountId: actor.account.id,
        role: actor.account.role,
        branchId: actor.account.branchId,
        therapistId: actor.account.therapistId,
      },
      name,
      payload,
    );
    if (!applied.ok) return NextResponse.json({ ok: false, error: applied.error, alternatives: applied.alternatives }, { status: 409 });

    if (name === "saveAccount") {
      await provisionAccount(payload, applied.data);
    }

    await persistOperationalSnapshot(applied.db);
    const service = createServiceClient();
    await service.from("pos_operations").upsert({
      operation_id: operationId,
      account_id: actor.account.id,
      name,
      result: { ok: true, data: applied.data },
    });
    const db = await loadLiveSnapshot(actor);
    return NextResponse.json({ ok: true, data: applied.data, db, operationId });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : "The operation could not be saved.";
    return NextResponse.json({ ok: false, error: message }, { status: 502 });
  }
}

async function provisionAccount(payload: Record<string, unknown>, data: unknown) {
  const accountId = data && typeof data === "object" && "accountId" in data ? String((data as { accountId: string }).accountId) : "";
  const username = String(payload.username ?? "")
    .trim()
    .toLowerCase();
  const password = String(payload.password ?? "");
  if (!accountId || !username) return;
  const service = createServiceClient();
  const existing = await service.from("pos_identity").select("username").eq("username", username).maybeSingle();
  if (existing.data) return;
  if (password.length < 10) {
    throw new Error("A new live account needs a password of at least 10 characters.");
  }
  const email = `${username}@pos.invalid`;
  const created = await service.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (created.error || !created.data.user) {
    throw new Error(created.error?.message ?? "The login could not be created.");
  }
  const mapped = await service.from("pos_identity").insert({
    username,
    auth_user_id: created.data.user.id,
    auth_email: email,
  });
  if (mapped.error) throw new Error(mapped.error.message);
}
