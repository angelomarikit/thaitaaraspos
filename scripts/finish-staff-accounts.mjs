import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

for (const line of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
  const match = line.match(/^\s*([^#=]+)=(.*)$/);
  if (!match) continue;
  process.env[match[1].trim()] = match[2].trim().replace(/^"|"$/g, "");
}

const staffPassword = process.env.POS_STAFF_PASSWORD ?? "thaitaaras123";

const rows = [
  {
    id: "acct-staff-mv",
    username: "mv.staff@thaitaaras.com",
    email: "mv.staff@thaitaaras.com",
    displayName: "Masapang Victoria Staff",
    branchId: "branch-masapang",
    therapistId: "th-live-mv-staff",
    therapistName: "Masapang Victoria Therapist",
  },
  {
    id: "acct-staff-bay",
    username: "bay.staff@thaitaaras.com",
    email: "bay.staff@thaitaaras.com",
    displayName: "Bay Staff",
    branchId: "branch-bay",
    therapistId: "th-live-bay-staff",
    therapistName: "Bay Therapist",
  },
];

const service = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

async function ensureAuthUser(email, password) {
  const listed = await service.auth.admin.listUsers({ perPage: 200 });
  if (listed.error) throw listed.error;
  const existing = listed.data.users.find((user) => user.email?.toLowerCase() === email.toLowerCase());
  if (existing) {
    const updated = await service.auth.admin.updateUserById(existing.id, { password, email_confirm: true });
    if (updated.error) throw updated.error;
    return existing.id;
  }
  const created = await service.auth.admin.createUser({ email, password, email_confirm: true });
  if (created.error || !created.data.user) throw new Error(created.error?.message ?? "auth create failed");
  return created.data.user.id;
}

for (const row of rows) {
  const existing = await service.from("pos_accounts").select("id").eq("id", row.id).maybeSingle();
  if (existing.data) {
    console.log(`skip ${row.username} (already present)`);
    continue;
  }

  const authUserId = await ensureAuthUser(row.email, staffPassword);

  const account = await service.from("pos_accounts").insert({
    id: row.id,
    username: row.username,
    display_name: row.displayName,
    role: "staff",
    branch_id: row.branchId,
    therapist_id: row.therapistId,
    active: true,
  });
  if (account.error) throw new Error(`${row.username} account: ${account.error.message}`);

  const identity = await service.from("pos_identity").insert({
    username: row.username,
    auth_user_id: authUserId,
    auth_email: row.email,
  });
  if (identity.error) throw new Error(`${row.username} identity: ${identity.error.message}`);

  const therapist = await service.from("pos_therapists").insert({
    id: row.therapistId,
    branch_id: row.branchId,
    name: row.therapistName,
    skills: ["Traditional Massage"],
    status: "off_duty",
    account_id: row.id,
    archived: false,
    manual_unavailable: false,
  });
  if (therapist.error) throw new Error(`${row.username} therapist: ${therapist.error.message}`);

  console.log(`ready ${row.username}`);
}