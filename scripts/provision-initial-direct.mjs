/**
 * Provision initial accounts directly with the service role (no dev server).
 *
 *   npx tsx scripts/provision-initial-direct.mjs
 *
 * Requires .env.local: NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY,
 * POS_ADMIN_PASSWORD, POS_STAFF_PASSWORD
 */

import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { provisionInitialAccounts } from "../src/lib/pos/server/provision-initial.ts";

for (const line of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
  const match = line.match(/^\s*([^#=]+)=(.*)$/);
  if (!match) continue;
  process.env[match[1].trim()] = match[2].trim().replace(/^"|"$/g, "");
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const adminPassword = process.env.POS_ADMIN_PASSWORD;
const staffPassword = process.env.POS_STAFF_PASSWORD;
if (!url || !key) throw new Error("Supabase env is not set.");
if (!adminPassword || !staffPassword) throw new Error("Set POS_ADMIN_PASSWORD and POS_STAFF_PASSWORD.");

const service = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

const created = await provisionInitialAccounts(service, adminPassword, staffPassword);
console.log("Accounts upserted:");
for (const line of created) console.log(`- ${line}`);
console.log("If branch users were still on staff, run supabase/scripts/promote-branch-users-to-reception.sql in the SQL Editor.");