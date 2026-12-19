import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

for (const line of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
  const match = line.match(/^\s*([^#=]+)=(.*)$/);
  if (!match) continue;
  process.env[match[1].trim()] = match[2].trim().replace(/^"|"$/g, "");
}

const username = "adminpos@thaitaaras.com";
const password = process.env.POS_ADMIN_PASSWORD ?? "!8Exd4ms4";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

const service = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
const anon = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });

const identity = await service.from("pos_identity").select("username, auth_email").eq("username", username).maybeSingle();
console.log("pos_identity", identity.error?.message ?? identity.data ?? "none");

const account = await service
  .from("pos_accounts")
  .select("id, username, role, branch_id, active")
  .eq("username", username)
  .maybeSingle();
console.log("pos_accounts", account.error?.message ?? account.data ?? "none");

const authEmail = identity.data?.auth_email ?? `${username}@pos.invalid`;
const signed = await anon.auth.signInWithPassword({ email: authEmail, password });
console.log("auth_signin_email", authEmail);
console.log("auth_signin", signed.error?.message ?? "ok");

const direct = await anon.auth.signInWithPassword({ email: username, password });
console.log("auth_signin_direct", direct.error?.message ?? "ok");

const count = await service.from("pos_identity").select("username", { count: "exact", head: true });
console.log("identity_count", count.error?.message ?? count.count);