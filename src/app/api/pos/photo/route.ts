import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/pos/server/clients";
import { serverSupabaseConfigured } from "@/lib/pos/server/env";
import { readServerActor } from "@/lib/pos/server/session";

const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp"]);

export async function POST(request: Request) {
  if (!serverSupabaseConfigured()) {
    return NextResponse.json({ ok: false, error: "Live photo storage is not configured." }, { status: 503 });
  }
  const actor = await readServerActor();
  if (!actor) return NextResponse.json({ ok: false, error: "Sign in before changing a photo." }, { status: 401 });
  if (actor.account.role === "staff") {
    return NextResponse.json({ ok: false, error: "Staff accounts cannot change therapist photos." }, { status: 403 });
  }

  const form = await request.formData();
  const therapistId = String(form.get("therapistId") ?? "");
  const file = form.get("file");
  if (!therapistId || !(file instanceof File)) {
    return NextResponse.json({ ok: false, error: "Choose a therapist and an image." }, { status: 400 });
  }
  if (!ALLOWED.has(file.type)) {
    return NextResponse.json({ ok: false, error: "Use a JPEG, PNG, or WebP image." }, { status: 400 });
  }
  if (file.size > 250_000) {
    return NextResponse.json({ ok: false, error: "Use an image under 250 KB." }, { status: 400 });
  }

  const service = createServiceClient();
  const therapist = await service.from("pos_therapists").select("id, branch_id").eq("id", therapistId).maybeSingle();
  if (!therapist.data) return NextResponse.json({ ok: false, error: "That therapist was not found." }, { status: 404 });
  if (actor.account.role !== "owner" && actor.account.branchId !== therapist.data.branch_id) {
    return NextResponse.json({ ok: false, error: "That branch is outside this account." }, { status: 403 });
  }

  const extension = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
  const path = `${therapist.data.branch_id}/${therapist.data.id}.${extension}`;
  const bytes = new Uint8Array(await file.arrayBuffer());
  const uploaded = await service.storage.from("pos-therapist-photos").upload(path, bytes, {
    contentType: file.type,
    upsert: true,
  });
  if (uploaded.error) return NextResponse.json({ ok: false, error: uploaded.error.message }, { status: 502 });
  const saved = await service.from("pos_therapists").update({ photo_path: path }).eq("id", therapistId);
  if (saved.error) return NextResponse.json({ ok: false, error: saved.error.message }, { status: 502 });
  return NextResponse.json({ ok: true, path });
}

export async function DELETE(request: Request) {
  if (!serverSupabaseConfigured()) {
    return NextResponse.json({ ok: false, error: "Live photo storage is not configured." }, { status: 503 });
  }
  const actor = await readServerActor();
  if (!actor || actor.account.role === "staff") {
    return NextResponse.json({ ok: false, error: "Staff accounts cannot change therapist photos." }, { status: 403 });
  }
  const therapistId = new URL(request.url).searchParams.get("therapistId") ?? "";
  const service = createServiceClient();
  const therapist = await service.from("pos_therapists").select("id, branch_id, photo_path").eq("id", therapistId).maybeSingle();
  if (!therapist.data) return NextResponse.json({ ok: false, error: "That therapist was not found." }, { status: 404 });
  if (actor.account.role !== "owner" && actor.account.branchId !== therapist.data.branch_id) {
    return NextResponse.json({ ok: false, error: "That branch is outside this account." }, { status: 403 });
  }
  if (therapist.data.photo_path) {
    await service.storage.from("pos-therapist-photos").remove([therapist.data.photo_path]);
  }
  await service.from("pos_therapists").update({ photo_path: null }).eq("id", therapistId);
  return NextResponse.json({ ok: true });
}
