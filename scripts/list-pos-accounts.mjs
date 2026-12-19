import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

for (const line of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
  const match = line.match(/^\s*([^#=]+)=(.*)$/);
  if (!match) continue;
  process.env[match[1].trim()] = match[2].trim().replace(/^"|"$/g, "");
}

const service = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const accounts = await service.from("pos_accounts").select("username, role, branch_id, therapist_id, active").order("username");
console.log(accounts.error?.message ?? accounts.data);
const identities = await service.from("pos_identity").select("username").order("username");
console.log("identities", identities.error?.message ?? identities.data);
const therapists = await service.from("pos_therapists").select("id, branch_id, account_id").like("id", "th-live%");
console.log("therapists", therapists.error?.message ?? therapists.data);