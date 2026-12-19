import "server-only";

import { createServiceClient, createUserClient } from "@/lib/pos/server/clients";
import { GENERIC_LOGIN_ERROR } from "@/lib/pos/config";
import type { Account } from "@/lib/pos/types";

export { GENERIC_LOGIN_ERROR };

export interface ServerActor {
  account: Account;
  authUserId: string;
}

export async function readServerActor(): Promise<ServerActor | null> {
  const userClient = await createUserClient();
  const { data, error } = await userClient.auth.getUser();
  if (error || !data.user) return null;
  const service = createServiceClient();
  const identity = await service.from("pos_identity").select("username").eq("auth_user_id", data.user.id).maybeSingle();
  if (identity.error || !identity.data) return null;
  const account = await service
    .from("pos_accounts")
    .select("id, username, display_name, role, branch_id, therapist_id, active")
    .eq("username", identity.data.username)
    .maybeSingle();
  if (account.error || !account.data || !account.data.active) return null;
  return {
    authUserId: data.user.id,
    account: {
      id: account.data.id,
      username: account.data.username,
      displayName: account.data.display_name,
      role: account.data.role,
      branchId: account.data.branch_id,
      therapistId: account.data.therapist_id,
      active: account.data.active,
      synthetic: false,
    },
  };
}

export function normalizeUsername(username: string): string {
  return username.trim().toLowerCase();
}
