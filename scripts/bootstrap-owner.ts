/**
 * Private owner bootstrap. Run only on a machine that already has the service role.
 * Does not print the password. Does not create a second active owner.
 *
 *   npx tsx scripts/bootstrap-owner.ts
 *
 * Required environment:
 *   NEXT_PUBLIC_SUPABASE_URL
 *   SUPABASE_SERVICE_ROLE_KEY
 *   POS_OWNER_USERNAME
 *   POS_OWNER_PASSWORD
 */

import { createClient } from "@supabase/supabase-js";

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set.`);
  return value;
}

async function main() {
  const url = required("NEXT_PUBLIC_SUPABASE_URL");
  const serviceKey = required("SUPABASE_SERVICE_ROLE_KEY");
  const username = required("POS_OWNER_USERNAME").trim().toLowerCase();
  const password = required("POS_OWNER_PASSWORD");
  if (password.length < 10) throw new Error("POS_OWNER_PASSWORD must be at least 10 characters.");

  const service = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const owners = await service.from("pos_accounts").select("id, username, active").eq("role", "owner").eq("active", true);
  if (owners.error) throw new Error(owners.error.message);
  if ((owners.data ?? []).some((row) => row.username !== username)) {
    throw new Error("An active owner already exists. This script will not create a second owner.");
  }

  const email = `${username}@pos.invalid`;
  const existingIdentity = await service.from("pos_identity").select("auth_user_id").eq("username", username).maybeSingle();
  let authUserId = existingIdentity.data?.auth_user_id as string | undefined;
  if (!authUserId) {
    const created = await service.auth.admin.createUser({ email, password, email_confirm: true });
    if (created.error || !created.data.user) throw new Error(created.error?.message ?? "Auth user was not created.");
    authUserId = created.data.user.id;
  }

  const accountId = "acct-owner";
  const account = await service.from("pos_accounts").upsert({
    id: accountId,
    username,
    display_name: "Owner",
    role: "owner",
    branch_id: null,
    therapist_id: null,
    active: true,
  });
  if (account.error) throw new Error(account.error.message);

  const identity = await service.from("pos_identity").upsert({
    username,
    auth_user_id: authUserId,
    auth_email: email,
  });
  if (identity.error) throw new Error(identity.error.message);
  console.log(`Owner ${username} is ready. The password was not printed.`);
}

main().catch((cause) => {
  console.error(cause instanceof Error ? cause.message : cause);
  process.exit(1);
});
