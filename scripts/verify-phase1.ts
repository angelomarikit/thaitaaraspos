import { authenticate, demoAccessEnabled } from "../src/lib/pos/auth";
import { rangeForPreset } from "../src/lib/pos/manila";
import { buildOwnerReport, rowsMatchOwnerTotal } from "../src/lib/pos/reports";
import {
  EXPECTED_TODAY_NET,
  EXPECTED_YESTERDAY_NET,
  createSeed,
  isPasswordFree,
} from "../src/lib/pos/seed";

const now = new Date("2026-12-19T02:00:00.000Z");
const db = createSeed(now);

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
}

function nets(preset: "today" | "yesterday" | "week" | "month") {
  const range = rangeForPreset(preset, now);
  if ("error" in range) throw new Error(range.error);
  const report = buildOwnerReport(db, range);
  assert(rowsMatchOwnerTotal(report), `${preset} branch rows do not match the owner total`);
  return report;
}

const today = nets("today");
const yesterday = nets("yesterday");
nets("week");
nets("month");

const byCode = (report: ReturnType<typeof buildOwnerReport>) =>
  Object.fromEntries(report.rows.map((row) => [row.branch.code, row.sales.netCentavos]));

const todayNets = byCode(today);
assert(todayNets.LB === EXPECTED_TODAY_NET.LB, `LB today ${todayNets.LB}`);
assert(todayNets.MV === EXPECTED_TODAY_NET.MV, `MV today ${todayNets.MV}`);
assert(todayNets.BAY === EXPECTED_TODAY_NET.BAY, `BAY today ${todayNets.BAY}`);
assert(today.totals.netCentavos === 300_000, `owner today ${today.totals.netCentavos}`);
assert(today.totals.paidTickets === 3, `paid tickets ${today.totals.paidTickets}`);

const yesterdayNets = byCode(yesterday);
assert(yesterdayNets.LB === EXPECTED_YESTERDAY_NET.LB, `LB yesterday ${yesterdayNets.LB}`);
assert(yesterdayNets.MV === EXPECTED_YESTERDAY_NET.MV, `MV yesterday ${yesterdayNets.MV}`);
assert(yesterdayNets.BAY === EXPECTED_YESTERDAY_NET.BAY, `BAY yesterday ${yesterdayNets.BAY}`);
assert(yesterday.totals.netCentavos === 150_000, `owner yesterday ${yesterday.totals.netCentavos}`);

const bay = today.rows.find((row) => row.branch.code === "BAY");
const mv = today.rows.find((row) => row.branch.code === "MV");
assert(bay?.lowStock === "unavailable", "Bay stock should be unavailable");
assert(mv?.sales.status === "zero", "Masapang should show zero sales");
assert(db.branches.length === 3, "Only three POS branches");
assert(isPasswordFree(db), "Demo data contains a password field");
assert(JSON.stringify(db).includes("DemoOnly-2026") === false, "Demo password was stored");
assert(demoAccessEnabled("production") === false, "Demo access must be off in production");
assert(demoAccessEnabled("development") === true, "Demo access must be on in development");

const inactive = authenticate({
  username: "lb.reception02",
  password: "DemoOnly-2026",
  db,
  demoEnabled: true,
});
assert(!inactive.ok && inactive.ok === false && inactive.error.includes("inactive"), inactive.ok ? "" : inactive.error);

const bad = authenticate({
  username: "owner",
  password: "wrong",
  db,
  demoEnabled: true,
});
assert(!bad.ok, "Wrong password should fail");

const blocked = authenticate({
  username: "owner",
  password: "DemoOnly-2026",
  db,
  demoEnabled: false,
});
assert(!blocked.ok && blocked.ok === false && blocked.error.includes("production"), "Production gate");

const owner = authenticate({
  username: " Owner ",
  password: "DemoOnly-2026",
  db,
  demoEnabled: true,
});
assert(owner.ok, "Owner sign-in should succeed");

const yesterdayKey = rangeForPreset("yesterday", now);
if ("error" in yesterdayKey) throw new Error(yesterdayKey.error);
const custom = rangeForPreset("custom", now, { from: yesterdayKey.from, to: yesterdayKey.to });
if ("error" in custom) throw new Error(custom.error);
const customReport = buildOwnerReport(db, custom);
assert(customReport.totals.netCentavos === yesterday.totals.netCentavos, "Custom range should match yesterday");

console.log(
  JSON.stringify({
    today: today.totals.netCentavos,
    yesterday: yesterday.totals.netCentavos,
    branches: todayNets,
    bayStock: bay?.lowStock,
    passed: true,
  }),
);
