/**
 * Branch POS logins should use the receptionist role.
 * Run once if branch accounts were created as therapist staff by mistake.
 *
 *   npx tsx scripts/promote-branch-users-to-reception.ts
 */

import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

for (const line of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
  const match = line.match(/^\s*([^#=]+)=(.*)$/);
  if (!match) continue;
  process.env[match[1].trim()] = match[2].trim().replace(/^"|"$/g, "");
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) throw new Error("Supabase env is not set.");

const service = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

const rows = [
  { id: "acct-staff-lb", displayName: "Los Baños Reception", therapistId: "th-live-lb-staff", branchId: "branch-los-banos" },
  { id: "acct-staff-mv", displayName: "Masapang Victoria Reception", therapistId: "th-live-mv-staff", branchId: "branch-masapang" },
  { id: "acct-staff-bay", displayName: "Bay Reception", therapistId: "th-live-bay-staff", branchId: "branch-bay" },
];

for (const row of rows) {
  const account = await service
    .from("pos_accounts")
    .update({
      role: "receptionist",
      display_name: row.displayName,
      branch_id: row.branchId,
      therapist_id: null,
      active: true,
    })
    .eq("id", row.id);
  if (account.error) throw new Error(`${row.id}: ${account.error.message}`);

  const therapist = await service.from("pos_therapists").update({ account_id: null }).eq("id", row.therapistId);
  if (therapist.error) throw new Error(`${row.therapistId}: ${therapist.error.message}`);

  console.log(`promoted ${row.id} to receptionist (${row.branchId})`);
}