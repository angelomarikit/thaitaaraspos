import type { SupabaseClient } from "@supabase/supabase-js";

type Row = {
  id: string;
  username: string;
  email: string;
  password: string;
  displayName: string;
  role: "owner" | "staff";
  branchId: string | null;
  therapistId: string | null;
  therapistName: string | null;
};

const BRANCH_LB = "branch-los-banos";
const BRANCH_MV = "branch-masapang";
const BRANCH_BAY = "branch-bay";

export function buildInitialAccountRows(adminPassword: string, staffPassword: string): Row[] {
  return [
    {
      id: "acct-owner-adminpos",
      username: "adminpos@thaitaaras.com",
      email: "adminpos@thaitaaras.com",
      password: adminPassword,
      displayName: "POS Administrator",
      role: "owner",
      branchId: null,
      therapistId: null,
      therapistName: null,
    },
    {
      id: "acct-staff-lb",
      username: "lb.staff@thaitaaras.com",
      email: "lb.staff@thaitaaras.com",
      password: staffPassword,
      displayName: "Los Baños Staff",
      role: "staff",
      branchId: BRANCH_LB,
      therapistId: "th-live-lb-staff",
      therapistName: "Los Baños Therapist",
    },
    {
      id: "acct-staff-mv",
      username: "mv.staff@thaitaaras.com",
      email: "mv.staff@thaitaaras.com",
      password: staffPassword,
      displayName: "Masapang Victoria Staff",
      role: "staff",
      branchId: BRANCH_MV,
      therapistId: "th-live-mv-staff",
      therapistName: "Masapang Victoria Therapist",
    },
    {
      id: "acct-staff-bay",
      username: "bay.staff@thaitaaras.com",
      email: "bay.staff@thaitaaras.com",
      password: staffPassword,
      displayName: "Bay Staff",
      role: "staff",
      branchId: BRANCH_BAY,
      therapistId: "th-live-bay-staff",
      therapistName: "Bay Therapist",
    },
  ];
}

async function ensureAuthUser(
  service: SupabaseClient,
  email: string,
  password: string,
): Promise<string> {
  const listed = await service.auth.admin.listUsers({ perPage: 200 });
  if (listed.error) throw new Error(listed.error.message);
  const existing = listed.data.users.find((user) => user.email?.toLowerCase() === email.toLowerCase());
  if (existing) {
    const updated = await service.auth.admin.updateUserById(existing.id, { password, email_confirm: true });
    if (updated.error) throw new Error(updated.error.message);
    return existing.id;
  }
  const created = await service.auth.admin.createUser({ email, password, email_confirm: true });
  if (created.error || !created.data.user) throw new Error(created.error?.message ?? "Auth user was not created.");
  return created.data.user.id;
}

export async function provisionInitialAccounts(
  service: SupabaseClient,
  adminPassword: string,
  staffPassword: string,
): Promise<string[]> {
  const rows = buildInitialAccountRows(adminPassword, staffPassword);
  const owners = rows.filter((row) => row.role === "owner");
  if (owners.length !== 1) throw new Error("Expected exactly one owner row.");

  const activeOwners = await service.from("pos_accounts").select("id, username").eq("role", "owner").eq("active", true);
  if (activeOwners.error) throw new Error(activeOwners.error.message);
  const otherOwner = (activeOwners.data ?? []).find((row) => row.username !== owners[0].username);
  if (otherOwner) {
    throw new Error(`Another active owner already exists (${otherOwner.username}). Refusing to add a second owner.`);
  }

  const branches = await service
    .from("pos_branches")
    .select("id")
    .in("id", [BRANCH_LB, BRANCH_MV, BRANCH_BAY]);
  if (branches.error) throw new Error(branches.error.message);
  if ((branches.data ?? []).length !== 3) {
    throw new Error("One or more POS branches are missing. Run pos_branches.sql first.");
  }

  const created: string[] = [];

  for (const row of rows) {
    const authUserId = await ensureAuthUser(service, row.email, row.password);

    const existingAccount = await service.from("pos_accounts").select("id").eq("id", row.id).maybeSingle();
    if (!existingAccount.data) {
      const account = await service.from("pos_accounts").insert({
        id: row.id,
        username: row.username,
        display_name: row.displayName,
        role: row.role,
        branch_id: row.branchId,
        therapist_id: row.therapistId,
        active: true,
      });
      if (account.error) throw new Error(`${row.username}: ${account.error.message}`);
    }

    const existingIdentity = await service.from("pos_identity").select("username").eq("username", row.username).maybeSingle();
    if (!existingIdentity.data) {
      const identity = await service.from("pos_identity").insert({
        username: row.username,
        auth_user_id: authUserId,
        auth_email: row.email,
      });
      if (identity.error) throw new Error(`${row.username}: ${identity.error.message}`);
    } else {
      const identity = await service
        .from("pos_identity")
        .update({ auth_user_id: authUserId, auth_email: row.email })
        .eq("username", row.username);
      if (identity.error) throw new Error(`${row.username}: ${identity.error.message}`);
    }

    if (row.role === "staff" && row.branchId && row.therapistId && row.therapistName) {
      const existingTherapist = await service.from("pos_therapists").select("id").eq("id", row.therapistId).maybeSingle();
      if (!existingTherapist.data) {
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
        if (therapist.error) throw new Error(`${row.username}: ${therapist.error.message}`);
      }

      const link = await service.from("pos_accounts").update({ therapist_id: row.therapistId }).eq("id", row.id);
      if (link.error) throw new Error(`${row.username}: ${link.error.message}`);
    }

    created.push(`${row.username} (${row.role}${row.branchId ? ` · ${row.branchId}` : ""})`);
  }

  return created;
}