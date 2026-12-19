import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

for (const line of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
  const match = line.match(/^\s*([^#=]+)=(.*)$/);
  if (!match) continue;
  process.env[match[1].trim()] = match[2].trim().replace(/^"|"$/g, "");
}

const emails = new Set([
  "adminpos@thaitaaras.com",
  "lb.staff@thaitaaras.com",
  "mv.staff@thaitaaras.com",
  "bay.staff@thaitaaras.com",
]);

const service = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const listed = await service.auth.admin.listUsers({ perPage: 50 });
if (listed.error) throw listed.error;
const count = listed.data.users.filter((user) => emails.has((user.email ?? "").toLowerCase())).length;
console.log(`auth_users_ready=${count}`);
process.exit(count === 4 ? 0 : 1);