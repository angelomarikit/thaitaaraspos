# Thai Taaras POS progress

Master plan: `Thai-Taaras-POS.md`.

The public website and CMS live in the existing Vite app at `C:\thai massage` and were inspected, not modified. This workspace is the POS app: Next.js 16, React 19, TypeScript, and Tailwind v4. Phase 3 adds additive `pos_` SQL and server routes. The live website database was not changed. Sample data loads only when `NEXT_PUBLIC_POS_DEMO=1` in development and Supabase is unset.

## Phase 1 | Responsive screens and shared demo data

- [x] 1. Reuse the approved Thai Taaras logo if present. Use white surfaces, plum #301D32 text, violet #79529B primary actions, magenta #C2185B highlights and restrained gold #D4AF37 accents. Use readable sans-serif type, clear hierarchy and compact spacing. Avoid large decorative banners. Use initials when a therapist photo is missing.
- [x] 2. Define typed models and a data access interface for accounts, branches, catalog, schedules, bookings, sessions, payments, stock movements and reports. Use a single local demo store behind that interface. Persist demo changes across refresh and provide a reset control. Keep synthetic records clearly marked. Never store passwords in demo data. Reuse verified services and prices from the repository. Label any invented catalog items as samples.
- [x] 3. Build username and password login with password visibility, validation and error states. Provide development-only demo access for the owner, each branch receptionist and a staff member. Route users automatically. Display current branch, user, role and shift in the header. Include sign-out. Demo mode must be visibly labeled and disabled in production.
- [x] 4. Build the owner's mobile home first. Show today's net sales and three branch rows with sales, paid tickets, active sessions, available therapists and low-stock counts. Tap a branch to open its detailed sales, stock and activity. Add Today, Yesterday, Week, Month and custom dates, plus last refresh time. Show zero sales and unavailable data distinctly.
- [x] 5. Add owner navigation for Sales & Receipts, Inventory & Transfers, Activity Log, Therapists, Services & Products, Accounts, Reports and Settings. Group Attendance, Commissions, Expenses and SMS under More. Show clear empty states for pending Phase 2 features.
- [x] 6. Build the receptionist home around New Walk-in, Today's Bookings, Therapist Board, Rooms/Beds, Active Sessions, Checkout, Customers, Sales History, Stock and My Shift. Put the next appointment, wait time and current sessions above secondary actions. Build My Day for staff.
- [x] 7. Use desktop sidebar and split service/cart view, tablet collapsible navigation and phone bottom navigation with a sticky cart total. Convert wide tables to drill-down lists on phones. Keep controls at least 44px tall. Support keyboards, visible focus, text status labels, loading, empty, error and retry states.
- [x] 8. Verify at 360, 390, 768, 1024 and 1440px. Test landscape tablet, phone keyboard and long branch names. Confirm no page overflow, hidden checkout controls or clipped dialogs. Test role routing, refresh and sign-out. Verify the three branch rows add up to the owner total.

## Phase 2 | Complete branch operations and owner reporting

Completed in demo mode. Supabase is still disconnected.

- [x] 1. Let the owner manage service categories, durations, prices, add-ons, branch availability, retail products and consumables per service variant. Snapshot the sale price and supply recipe on each session. Use integer centavos for money, PHP formatting and Asia/Manila for reporting. Support 24-hour operation, overnight shifts and sessions crossing midnight.
- [x] 2. Let reception add, edit and archive local therapist profiles with name, photo upload/replace/remove, skills, shift, breaks and leave. Show photos, status text, assigned room, next booking and earliest free time. Include Available, Reserved, In session, On break, Off duty and Unavailable. Show why a therapist cannot be selected. Give reception a quick manual unavailable toggle with reason and optional end time. Preserve existing bookings and flag conflicts for reassignment.
- [x] 3. Add calendar and walk-in queue. Allow a guest or returning customer, service, duration, requested time, qualified therapist and optional room/bed. Check the entire time interval against shifts, breaks, leave, reservations, active sessions and cleaning buffers. Show alternatives when blocked. Prevent overlapping therapist or room use. Support reschedule, cancel, no-show and waitlist.
- [x] 4. Implement check-in, start, extend, reassign, finish and mark room ready. Derive timers from stored timestamps. Check conflicts on extensions. Show overdue sessions until explicitly finished. Keep service status separate from payment status. A finished unpaid service frees the therapist and stays in the checkout queue.
- [x] 5. Build a cart for services, add-ons and retail items. Record authorized discounts, cash tendered/change, GCash, Maya and card references. These are manual payment records. Require confirmation before marking paid. Generate a unique branch receipt number, printable receipt and searchable payment history. Prevent duplicate submissions. Owner-approved refunds and voids require a reason and preserve the original record.
- [x] 6. Track supplies in consistent base units such as mL or pieces. Deduct service supplies exactly once on session completion, retail goods once on paid sale. Never deduct the same supplies again at checkout. Record actual use for interrupted sessions. A refund leaves consumed supplies unchanged. Restock returned retail goods only when confirmed resalable.
- [x] 7. Implement receiving, usage, waste, owner-approved adjustments, physical counts and interbranch transfers with dispatch and receipt. Track in-transit stock separately. Record actor, branch, time, item, quantity, reason and source record. Flag shortages before starting. Require a documented owner resolution for discrepancies and preserve actual usage. Show per-branch thresholds, low-stock alerts and usage by service.
- [x] 8. Add opening float, cash collections, cash refunds, approved cash expenses, counted cash and variance at shift close. Separate digital payments from cash. Add attendance and a commission worksheet with owner-configurable rules, adjustments and approval. Leave rates unset until configured. Provide optional SMS reminder templates and a preview queue with consent status. Keep sending disabled until a provider is configured.
- [x] 9. Calculate net sales as paid amounts after discounts less refunds posted in the selected period. Exclude unpaid tickets and voided payments, avoid double reversals and keep expenses separate. Show gross sales, discounts, refunds, net sales, payment mix, top services, therapist performance and CSV export. Drill down to the original ticket and branch. Log account changes, session events, stock movements, payments and approvals with actor and time. Never log passwords.
- [x] 10. Run the acceptance scenario. Also test a conflicting booking, an unavailable therapist, a double checkout click, a cancelled booking, a midnight shift, a transfer and a refund. Confirm every enabled button works.

## Phase 3 | Supabase connection and production verification

SQL, server routes, and the setup guide are in the workspace. The live database was not migrated. Items that need a test database stay unchecked.

- [x] 1. Create ordered migrations for branches, profiles, therapist profiles, schedules, exceptions, rooms, customers, service variants, recipes, bookings, sessions, tickets, line items, payments, refunds, products, stock movements, transfers, shifts, expenses, attendance, commissions, notification preferences and audit events. Add foreign keys, branch consistency constraints, indexes, unique receipt numbers and unique operation IDs. Separate test fixtures from production branch seeds.
- [ ] 2. Use Supabase Auth with a server-side username lookup and password sign-in. Keep identity mapping private. Enforce unique normalized usernames, generic login errors, throttling, inactive-account checks and secure session handling. Bootstrap one owner privately and enforce one active owner. Require a branch for every receptionist and staff account. Never expose privileged keys or trust a client-supplied branch or role.
- [ ] 3. Enable Row Level Security for all exposed tables. Enforce owner, branch and individual permissions on reads, writes, views, functions, file access and realtime events. Prevent self-promotion, branch reassignment and direct ledger edits. Validate authorization on every sensitive operation. Store therapist images in private Storage with scoped access, file type and size checks, and temporary signed URLs.
- [ ] 4. Use database transactions for booking conflicts, session completion with stock use, checkout with payment and retail stock, transfers and refunds. Apply database-level overlap protection or locking. Make retries idempotent. Roll back incomplete operations. Derive dashboard reports from the same committed transactions. Keep audit events append-only for application users.
- [ ] 5. Replace the demo adapter with Supabase. Subscribe to authorized changes and refresh affected reports, stock and availability. Requery after reconnect. Show last sync, stale-data and failure indicators. Disable checkout when confirmation is impossible and reconcile uncertain requests by operation ID before retrying. Never silently fall back to sample data.
- [ ] 6. Test with separate sessions for the owner, all three receptionists and a staff account. Attempt cross-branch reads and writes via direct API requests and altered URLs. Verify private photo isolation, staff restrictions, disabled accounts and anonymous access denial. Race two bookings and two payment retries. Confirm only one succeeds per operation. Run the acceptance scenario with the owner dashboard open on a second device or browser.
- [x] 7. Deliver .env.example without secrets, ordered SQL files, a Supabase setup guide, private owner setup, backup and rollback steps, test results, and a Vercel deployment checklist. Clearly separate local verification from live verification. Do not reset an existing database, deploy publicly or send real SMS during testing.

## Evidence

Verified on December 19, 2026, Asia/Manila. Dev server `http://localhost:3000`. Production preview `http://localhost:3001`.

### Shared data and money

`npx tsx scripts/verify-phase1.ts` passed after the final UI fixes:

- Today net ₱3,000.00 = Los Baños ₱2,300.00 + Masapang ₱0.00 + Bay ₱700.00 (300000 = 230000 + 0 + 70000 centavos).
- Yesterday net ₱1,500.00 = Los Baños ₱1,000.00 + Masapang ₱500.00 + Bay ₱0.00. The Los Baños yesterday ticket is a ₱1,200 payment minus a ₱200 refund.
- A ₱990 void and a ₱400 unpaid ticket are excluded.
- Bay stock snapshot is `unavailable`, distinct from a zero count. Masapang today is `zero` / "No paid sales".
- The serialized demo database contains no password field.
- Custom range math for yesterday matches the yesterday preset. Production `demoAccessEnabled` is false. Inactive and unknown accounts are rejected. The owner account authenticates only when demo access is enabled.

The same today total and branch sum were visible on the owner home in the browser: "Three branches add up to ₱3,000.00." Yesterday in the browser showed ₱1,500.00 with the same three rows. Refresh updated "Last refresh" and kept the owner signed in. A custom range with the start after the end showed "The start date must be on or before the end date" and left the total at ₱3,000.00.

Website service names were copied from the existing catalog. Every website price is unpublished (₱0), so those rows stay unpublished. The only priced service, "Sample 60-minute massage" at ₱500.00, is labeled Sample. Demo records are labeled in the banner: "Demo mode · sample data · Supabase is not connected".

Cart quantity survived a reload through `localStorage` key `tt-pos-demo-v1`. Staff time-in survived a reload. Reset restored the seed and returned to login. Corrupt demo JSON showed "Demo data could not be read" with Try again and Reset demo. The session stores only `accountId` and `signedInAt`.

### Login, roles, and production gate

- Empty fields: "Enter your username and password."
- Wrong password: "That username or password is not valid."
- Inactive `lb.reception02`: "This account is inactive. Ask the owner to turn it on."
- Owner password sign-in landed on `/owner`. Sign-out returned to `/pos/login`. Opening `/owner` with no session redirected to `/pos/login`.
- `lb.reception01` lands on `/pos` (Los Baños). `lb.staff01` lands on `/pos/my-day` and is sent back there from `/owner`. Masapang reception stays on `/pos` with the long branch name.
- The password field stays `type="password"`. The toggle is labeled "Show password", `aria-pressed="false"`, and at least 44px. The reveal click was not performed; the browser blocked exposing the credential.
- Production preview has no demo banner and says "Demo sign-in is turned off in this build." A production search of the built JavaScript found `DemoOnly-2026` only under `.next/dev`, not in the production chunks. Settings says Supabase is not connected.

### Layouts

Measured with device metrics, then cleared so the tab returned to the user's own size.

| Viewport | What was checked |
| --- | --- |
| 1440×900 | Sidebar visible, bottom nav hidden, no horizontal overflow. |
| 1024×768 | Checkout uses the sidebar and a two-column service/cart grid. After scrolling 900px the cart stayed in view (`lg:sticky`). |
| 768×1024 | Sales uses the menu button and a drill-down list, not a table. The drawer listed Sales & Receipts and SMS and was not clipped. |
| 390×844 | Owner home uses the bottom nav. Branch rows and Refresh sit above it. The More sheet opened SMS without clipping. |
| 360×800 | Sales page, bottom nav, no horizontal overflow. Checkout "Take payment" stayed above the sticky total and is 44px tall. |
| 390×420 | Walk-in form. Bottom nav hides under 500px height. Inputs stay 44px. The page scrolls. |
| Landscape tablet | 1024×768 checkout covered the short landscape height. Sticky cart and checkout controls stayed reachable. |

Therapist board: Maya Santos uses the monogram image. The other therapists use initials. Masapang home shows empty next-appointment, wait, and session states with the full branch name and no overflow. Those Phase 1 controls were placeholders. Phase 2 turns the same screens into working demo workflows. The Send SMS button stays disabled until a provider exists.

Focus on Sign out computed as a 2px solid violet ring (`rgb(121, 82, 155)`). Escape closes the tablet drawer, the More sheet, and the reset dialog. Statuses use text, not color alone.

### Commands

- `npx eslint . --max-warnings 0` passed after Phase 2.
- `npx tsx scripts/verify-phase1.ts` still passed. Today remains ₱3,000.00 and yesterday ₱1,500.00 on a fresh seed.
- `npx tsx scripts/verify-phase2.ts` passed on a clean day: oil 980 mL, one GCash receipt, owner net ₱300.00 after the Bay ₱300 cash sale and the Los Baños refund.
- `npx next build` passed (Next.js 16.5.3).

### Phase 2 operations

`scripts/verify-phase2.ts` builds a clean day, creates a therapist with a photo, and runs the acceptance scenario in Asia/Manila:

- A 2:00 PM session is busy until 3:00 PM. A 2:30 PM overlap is rejected.
- Finishing posts 20 mL once. Oil goes from 1,000 mL to 980 mL. The service stays unpaid and net sales stay ₱0.00.
- GCash collection creates one receipt. The retry with the same operation id does not create a second receipt or touch the oil. Cash in the drawer does not rise.
- A ₱300.00 Bay cash sale makes the owner total ₱800.00. Bay is ₱300.00. Masapang stays ₱0.00.
- The owner refund brings the combined net to ₱300.00. Oil stays 980 mL. The activity row names the original receipt and the approving owner.
- An unavailable therapist cannot be booked. Cancelling a booking frees the slot. An overnight shift accepts a session that crosses midnight and rejects one after the shift ends. A towel transfer is in transit before the destination count changes. A void keeps the original row and is excluded from net sales. Closing a GCash-only shift has zero cash variance. The stored data contains no password.

In the browser, on the seeded day, Los Baños reception saved a 3:00 PM sample massage. A 3:30 PM overlap said Maya Santos is reserved until 4:00 PM. Start and finish posted the oil to 980 mL. Checkout took ₱500.00 by GCash as receipt `LB-20261219-0001`. A second click without confirmation did not add a receipt, and the oil stayed 980 mL. The owner refunded that receipt. The home returned to ₱3,000.00, with collected ₱3,500.00 and refunds ₱500.00, and the three branches still added up. Mark ready set Room 2 back to ready. Send SMS is disabled and the page says sending is off. Checkout at 390px had no horizontal overflow, and Take payment stayed 44px tall.

Demo changes now persist as a full snapshot in `localStorage`. Reset still rebuilds the sample day. Supabase is not connected.

### Phase 3 local verification

Verified on December 19, 2026, Asia/Manila. No migration was applied. The website project was not written to. No SMS was sent. Nothing was deployed.

- `npx tsx scripts/verify-phase3.ts` passed. Migrations are ordered `001` through `006`. The production seed has the three POS branches and no sample service. Test fixtures stay in `supabase/fixtures/pos_test_day.sql`. `.env.example` has empty placeholders. The staff redaction helper hides payments and customer phones. Demo stays off in production and stays off in development unless `NEXT_PUBLIC_POS_DEMO=1`.
- `npx tsx scripts/verify-phase1.ts` still passed. Today remains ₱3,000.00.
- `npx tsx scripts/verify-phase2.ts` still passed. Oil 980 mL, receipt `LB-20261219-0001`, net after refund ₱300.00.
- `npx tsc --noEmit`, `npx eslint . --max-warnings 0`, and `npx next build` passed.
- With no Supabase keys and no demo flag, `http://localhost:3000/pos/login` and the production preview `http://localhost:3003/pos/login` showed "POS is not configured" and "Sample data is not loaded automatically." `GET /api/pos/snapshot` and `POST /api/pos/login` on port 3003 returned HTTP 503.
- With `NEXT_PUBLIC_POS_DEMO=1`, owner sign-in on `http://localhost:3000` landed on `/owner`. Today net was ₱3,000.00 and the three branches added up. Opening `/pos` as the owner returned to `/owner`. Settings still said Local demo and Supabase not connected.
- A production search of `.next/static` found no `DemoOnly-2026` and no service role key.

### Phase 3 live checks not run

Docker and `psql` are not installed, so local Supabase could not start. No service role key or database password was available. These remain unverified:

- Applying the migrations and branch seed
- Owner bootstrap and live sign-in for the owner, three receptionists, and staff
- RLS cross-branch reads and writes, disabled accounts, and anonymous table access
- Private photo isolation and signed URLs
- Two overlapping bookings and two payment retries against the database
- The acceptance scenario with the owner dashboard open on a second device

## Changed files

New POS app in this workspace. The website and CMS were not edited.

- App shell: `package.json`, `tsconfig.json`, `next.config.ts`, `postcss.config.mjs`, `eslint.config.mjs`, `next-env.d.ts`, `.gitignore`
- Routes: `src/app/layout.tsx`, `src/app/page.tsx`, `src/app/globals.css`, `src/app/not-found.tsx`, `src/app/pos/login/page.tsx`, `src/app/pos/(workspace)/layout.tsx`, `src/app/pos/(workspace)/[[...slug]]/page.tsx`, `src/app/owner/layout.tsx`, `src/app/owner/[[...slug]]/page.tsx`
- Domain: `src/lib/pos/types.ts`, `manila.ts`, `money.ts`, `catalog.ts`, `seed.ts`, `reports.ts`, `storage.ts`, `auth.ts`, `repository.ts`, `select.ts`, `ops.ts`
- UI: `src/components/pos/PosProvider.tsx`, `ui.tsx`, `DateRangeBar.tsx`, `PosShell.tsx`, `Guard.tsx`, `RecordList.tsx`, `OwnerScreens.tsx`, `ReceptionScreens.tsx`, `branch-flow.tsx`, `owner-flow.tsx`
- Check: `scripts/verify-phase1.ts`, `scripts/verify-phase2.ts`
- Assets: `public/thai-taaras-logo.png` (copied from the website), `public/therapists/sample-monogram.svg`
- Tracking: `docs/pos-progress.md`
- Phase 3 SQL: `supabase/migrations/001_pos_schema.sql` through `006_pos_guards.sql`, `supabase/seed/pos_branches.sql`, `supabase/fixtures/pos_test_day.sql`
- Phase 3 server: `src/app/api/pos/*`, `src/proxy.ts`, `src/lib/pos/server/*`
- Phase 3 app: `src/lib/pos/config.ts`, `commands.ts`, `map-snapshot.ts`, `redact.ts`, and the login, shell, checkout, and operation screens
- Phase 3 setup: `.env.example`, `docs/supabase-setup.md`, `scripts/bootstrap-owner.ts`, `scripts/verify-phase3.ts`

## Blockers

Live Supabase verification is blocked on this machine: Docker and `psql` are missing, and no test-project service role was provided. The website database was left untouched.

## Next unchecked item

Phase 3, item 2. Apply the SQL on a test project, bootstrap the owner privately, then run the live Auth, RLS, race, and two-device checks.
