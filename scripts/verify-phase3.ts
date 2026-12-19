import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { GENERIC_LOGIN_ERROR, clientDemoEnabled, missingBackendMessage, supabasePublicConfigured } from "../src/lib/pos/config";
import { redactForRole } from "../src/lib/pos/redact";
import { createSeed } from "../src/lib/pos/seed";

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
}

const root = resolve(__dirname, "..");
const migrations = readdirSync(resolve(root, "supabase/migrations")).filter((name) => name.endsWith(".sql")).sort();
assert(
  migrations.join(",") ===
    [
      "001_pos_schema.sql",
      "002_pos_rls.sql",
      "003_pos_transactions.sql",
      "004_pos_storage.sql",
      "005_pos_realtime.sql",
      "006_pos_guards.sql",
    ].join(","),
  `Unexpected migration order: ${migrations.join(",")}`,
);

for (const name of migrations) {
  const sql = readFileSync(resolve(root, "supabase/migrations", name), "utf8");
  assert(!/drop table\s+(if exists\s+)?(public\.)?cms_/i.test(sql), `${name} drops a CMS table`);
  assert(!/truncate\s+(public\.)?cms_/i.test(sql), `${name} truncates a CMS table`);
}

const schema = readFileSync(resolve(root, "supabase/migrations/001_pos_schema.sql"), "utf8");
for (const table of [
  "pos_branches",
  "pos_accounts",
  "pos_identity",
  "pos_therapists",
  "pos_schedules",
  "pos_exceptions",
  "pos_rooms",
  "pos_customers",
  "pos_services",
  "pos_recipes",
  "pos_bookings",
  "pos_sessions",
  "pos_tickets",
  "pos_ticket_lines",
  "pos_payments",
  "pos_refunds",
  "pos_products",
  "pos_stock_movements",
  "pos_transfers",
  "pos_shifts",
  "pos_expenses",
  "pos_attendance",
  "pos_commission_rules",
  "pos_notification_preferences",
  "pos_audit_events",
]) {
  assert(schema.includes(`public.${table}`), `Schema is missing ${table}`);
}
assert(schema.includes("pos_bookings_therapist_overlap"), "Therapist overlap constraint is missing");
assert(schema.includes("receipt_no text not null unique"), "Receipt uniqueness is missing");
assert(schema.includes("operation_id text not null unique"), "Operation id uniqueness is missing");

const rls = readFileSync(resolve(root, "supabase/migrations/002_pos_rls.sql"), "utf8");
assert(rls.includes("enable row level security"), "RLS is not enabled");
assert(rls.includes("pos_account_role() <> 'staff'"), "Staff restrictions are missing");

const tx = readFileSync(resolve(root, "supabase/migrations/003_pos_transactions.sql"), "utf8");
for (const fn of ["pos_create_booking", "pos_finish_session", "pos_take_payment", "pos_refund_payment", "pos_dispatch_transfer", "pos_receive_transfer"]) {
  assert(tx.includes(fn), `Transaction function ${fn} is missing`);
}
assert(tx.includes("pg_advisory_xact_lock"), "Booking lock is missing");

const seed = readFileSync(resolve(root, "supabase/seed/pos_branches.sql"), "utf8");
const fixtures = readFileSync(resolve(root, "supabase/fixtures/pos_test_day.sql"), "utf8");
assert(seed.includes("branch-los-banos") && seed.includes("branch-masapang") && seed.includes("branch-bay"), "Production seed is missing a POS branch");
assert(!seed.includes("sample-massage-60"), "Production seed contains test fixtures");
assert(fixtures.includes("sample-massage-60"), "Test fixtures are missing the sample service");

const envExample = readFileSync(resolve(root, ".env.example"), "utf8");
assert(envExample.includes("NEXT_PUBLIC_SUPABASE_URL="), "Env example is missing the URL placeholder");
assert(envExample.includes("SUPABASE_SERVICE_ROLE_KEY="), "Env example is missing the service role placeholder");
assert(!/eyJ[A-Za-z0-9_-]+\./.test(envExample), "Env example contains a key-like value");
assert(!envExample.includes("supabase.co"), "Env example contains a project URL");

const clientFiles = [
  "src/components/pos/PosProvider.tsx",
  "src/app/pos/login/page.tsx",
  "src/lib/pos/config.ts",
];
for (const file of clientFiles) {
  const text = readFileSync(resolve(root, file), "utf8");
  assert(!text.includes("SUPABASE_SERVICE_ROLE_KEY"), `${file} references the service role key`);
}

assert(supabasePublicConfigured("", "") === false, "Empty public config should be unset");
assert(clientDemoEnabled("production", "1") === false, "Production demo must stay off");
assert(clientDemoEnabled("development", "") === false, "Demo must stay off without the explicit flag");
assert(clientDemoEnabled("development", "1") === true, "Explicit development demo flag should enable the demo");
assert(missingBackendMessage().includes("Sample data is not loaded automatically"), "Missing backend must refuse sample fallback");
assert(GENERIC_LOGIN_ERROR === "That username or password is not valid.", "Login error must stay generic");

const seedDb = createSeed(new Date("2026-12-19T02:00:00.000Z"));
const staff = redactForRole(seedDb, "staff", "th-lb-maya");
assert(staff.payments.length === 0, "Staff snapshot must hide payments");
assert(staff.customers.every((customer) => customer.phone === ""), "Staff snapshot must hide customer phones");
assert(seedDb.payments.length > 0, "Owner seed still has payments");

console.log(JSON.stringify({ migrations, passed: true, liveDatabase: false }));
