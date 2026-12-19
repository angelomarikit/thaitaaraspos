# Thai Taaras Wellness Spa | Cursor implementation brief

Save this file at the repository root. In Cursor Agent, attach @Thai-Taaras-POS.md and paste one prompt at a time. Keep this file in context across all three phases. Each checklist item is a task to implement and verify.

## Rules for every phase

Inspect the repository, README, project instructions, existing Thai Taaras assets, service data, routes and scripts before editing. Preserve the public website and CMS. Reuse the existing stack where practical. For a new app use Next.js App Router, TypeScript, Tailwind CSS and accessible components. Keep POS routes separate under /pos and owner routes under /owner. Use one codebase and one shared data model.

Create docs/pos-progress.md with the checklists below. Work through the requested phase in order. Mark an item complete only after verifying it. Record test evidence, changed files, blockers and the next unchecked item. Run available lint, type checks, tests and production build. Fix regressions. Stop after the requested phase and summarize results. Never claim a live integration or a passed test without evidence.

### Operating model

| Branch code | POS branch | Example username |
|---|---|---|
| LB | Los Baños, Laguna | lb.reception01 |
| MV | Masapang, Victoria, Laguna | mv.reception01 |
| BAY | Bay, Laguna | bay.reception01 |

Only enable these three POS branches. Keep other website locations untouched. Store stable IDs. The username prefix is for readability only. Resolve role and assigned branch from the authenticated account. No branch picker at login.

| Role | Landing page | Permissions |
|---|---|---|
| Owner (one admin account) | /owner | See all three branches together or individually. Manage accounts, catalog, stock, financial approvals, reports and settings. |
| Receptionist | /pos | Manage own branch queue, bookings, therapist profiles and availability, checkout, receipts, shift reconciliation and stock usage. Request sensitive corrections. |
| Staff | /pos/my-day | See own assignments, time in/out, breaks and session controls. Limit customer details to the assigned service. No financial reports or account management. |

Use individual logins. A therapist profile may exist without login access. Only the owner can create or link user accounts. Historical sales must keep their original branch and therapist even after account changes.

## Phase 1 | Responsive screens and shared demo data

**Paste into Cursor**

> Read @Thai-Taaras-POS.md. Implement Phase 1 now using the operating model and rules above. Build working screens and navigation with a shared demo data source. Leave Supabase disconnected. Demonstrate the owner, receptionist and staff journeys, then run the Phase 1 checks and stop.

- [ ] 1. Reuse the approved Thai Taaras logo if present. Use white surfaces, plum #301D32 text, violet #79529B primary actions, magenta #C2185B highlights and restrained gold #D4AF37 accents. Use readable sans-serif type, clear hierarchy and compact spacing. Avoid large decorative banners. Use initials when a therapist photo is missing.
- [ ] 2. Define typed models and a data access interface for accounts, branches, catalog, schedules, bookings, sessions, payments, stock movements and reports. Use a single local demo store behind that interface. Persist demo changes across refresh and provide a reset control. Keep synthetic records clearly marked. Never store passwords in demo data. Reuse verified services and prices from the repository. Label any invented catalog items as samples.
- [ ] 3. Build username and password login with password visibility, validation and error states. Provide development-only demo access for the owner, each branch receptionist and a staff member. Route users automatically. Display current branch, user, role and shift in the header. Include sign-out. Demo mode must be visibly labeled and disabled in production.
- [ ] 4. Build the owner's mobile home first. Show today's net sales and three branch rows with sales, paid tickets, active sessions, available therapists and low-stock counts. Tap a branch to open its detailed sales, stock and activity. Add Today, Yesterday, Week, Month and custom dates, plus last refresh time. Show zero sales and unavailable data distinctly.
- [ ] 5. Add owner navigation for Sales & Receipts, Inventory & Transfers, Activity Log, Therapists, Services & Products, Accounts, Reports and Settings. Group Attendance, Commissions, Expenses and SMS under More. Show clear empty states for pending Phase 2 features.
- [ ] 6. Build the receptionist home around New Walk-in, Today's Bookings, Therapist Board, Rooms/Beds, Active Sessions, Checkout, Customers, Sales History, Stock and My Shift. Put the next appointment, wait time and current sessions above secondary actions. Build My Day for staff.
- [ ] 7. Use desktop sidebar and split service/cart view, tablet collapsible navigation and phone bottom navigation with a sticky cart total. Convert wide tables to drill-down lists on phones. Keep controls at least 44px tall. Support keyboards, visible focus, text status labels, loading, empty, error and retry states.
- [ ] 8. Verify at 360, 390, 768, 1024 and 1440px. Test landscape tablet, phone keyboard and long branch names. Confirm no page overflow, hidden checkout controls or clipped dialogs. Test role routing, refresh and sign-out. Verify the three branch rows add up to the owner total.

## Phase 2 | Complete branch operations and owner reporting

**Paste into Cursor**

> Read @Thai-Taaras-POS.md and docs/pos-progress.md. Resolve any Phase 1 failures first. Implement Phase 2 using the existing shared data interface. Make every workflow below functional in demo mode. Use the acceptance scenario to prove the owner reports and branch records reconcile. Stop before connecting Supabase.

- [ ] 1. Let the owner manage service categories, durations, prices, add-ons, branch availability, retail products and consumables per service variant. Snapshot the sale price and supply recipe on each session. Use integer centavos for money, PHP formatting and Asia/Manila for reporting. Support 24-hour operation, overnight shifts and sessions crossing midnight.
- [ ] 2. Let reception add, edit and archive local therapist profiles with name, photo upload/replace/remove, skills, shift, breaks and leave. Show photos, status text, assigned room, next booking and earliest free time. Include Available, Reserved, In session, On break, Off duty and Unavailable. Show why a therapist cannot be selected. Give reception a quick manual unavailable toggle with reason and optional end time. Preserve existing bookings and flag conflicts for reassignment.
- [ ] 3. Add calendar and walk-in queue. Allow a guest or returning customer, service, duration, requested time, qualified therapist and optional room/bed. Check the entire time interval against shifts, breaks, leave, reservations, active sessions and cleaning buffers. Show alternatives when blocked. Prevent overlapping therapist or room use. Support reschedule, cancel, no-show and waitlist.
- [ ] 4. Implement check-in, start, extend, reassign, finish and mark room ready. Derive timers from stored timestamps. Check conflicts on extensions. Show overdue sessions until explicitly finished. Keep service status separate from payment status. A finished unpaid service frees the therapist and stays in the checkout queue.
- [ ] 5. Build a cart for services, add-ons and retail items. Record authorized discounts, cash tendered/change, GCash, Maya and card references. These are manual payment records. Require confirmation before marking paid. Generate a unique branch receipt number, printable receipt and searchable payment history. Prevent duplicate submissions. Owner-approved refunds and voids require a reason and preserve the original record.
- [ ] 6. Track supplies in consistent base units such as mL or pieces. Deduct service supplies exactly once on session completion, retail goods once on paid sale. Never deduct the same supplies again at checkout. Record actual use for interrupted sessions. A refund leaves consumed supplies unchanged. Restock returned retail goods only when confirmed resalable.
- [ ] 7. Implement receiving, usage, waste, owner-approved adjustments, physical counts and interbranch transfers with dispatch and receipt. Track in-transit stock separately. Record actor, branch, time, item, quantity, reason and source record. Flag shortages before starting. Require a documented owner resolution for discrepancies and preserve actual usage. Show per-branch thresholds, low-stock alerts and usage by service.
- [ ] 8. Add opening float, cash collections, cash refunds, approved cash expenses, counted cash and variance at shift close. Separate digital payments from cash. Add attendance and a commission worksheet with owner-configurable rules, adjustments and approval. Leave rates unset until configured. Provide optional SMS reminder templates and a preview queue with consent status. Keep sending disabled until a provider is configured.
- [ ] 9. Calculate net sales as paid amounts after discounts less refunds posted in the selected period. Exclude unpaid tickets and voided payments, avoid double reversals and keep expenses separate. Show gross sales, discounts, refunds, net sales, payment mix, top services, therapist performance and CSV export. Drill down to the original ticket and branch. Log account changes, session events, stock movements, payments and approvals with actor and time. Never log passwords.
- [ ] 10. Run the scenario below. Also test a conflicting booking, an unavailable therapist, a double checkout click, a cancelled booking, a midnight shift, a transfer and a refund. Confirm every enabled button works.

### Acceptance scenario for Phases 2 and 3

Use a clean test day and sample data only. Start Los Baños with 1,000 mL oil and the other branches with zero sales. Create a therapist with a photo. Schedule a 60-minute sample massage at ₱500 using 20 mL of oil.

| Action | Expected result |
|---|---|
| Start at 2 PM | Therapist appears busy until 3 PM. A 2:30 PM overlapping booking is rejected. |
| Finish the session | Oil becomes 980 mL. Therapist is free if otherwise eligible. Unpaid balance is ₱500. Net sales remain ₱0. |
| Collect ₱500 via GCash and retry | One receipt, ₱500 Los Baños sales, ₱500 owner total, no cash increase. Oil stays at 980 mL. |
| Record a ₱300 cash sale in Bay | Owner total is ₱800. Bay shows ₱300. Masapang shows ₱0. |
| Owner refunds the Los Baños payment that day | Combined net sales become ₱300. Oil remains 980 mL. The activity log identifies the original ticket and approving owner. |

## Phase 3 | Supabase connection and production verification

**Paste into Cursor**

> Read @Thai-Taaras-POS.md and docs/pos-progress.md. Implement Phase 3 through the existing data interface. Inspect existing Supabase migrations and auth before writing additive changes. Preserve website and CMS data. Produce versioned SQL, setup instructions and automated tests. Use local or test infrastructure for verification. If credentials are missing, complete all independent work and identify exactly which live checks remain unverified.

- [ ] 1. Create ordered migrations for branches, profiles, therapist profiles, schedules, exceptions, rooms, customers, service variants, recipes, bookings, sessions, tickets, line items, payments, refunds, products, stock movements, transfers, shifts, expenses, attendance, commissions, notification preferences and audit events. Add foreign keys, branch consistency constraints, indexes, unique receipt numbers and unique operation IDs. Separate test fixtures from production branch seeds.
- [ ] 2. Use Supabase Auth with a server-side username lookup and password sign-in. Keep identity mapping private. Enforce unique normalized usernames, generic login errors, throttling, inactive-account checks and secure session handling. Bootstrap one owner privately and enforce one active owner. Require a branch for every receptionist and staff account. Never expose privileged keys or trust a client-supplied branch or role.
- [ ] 3. Enable Row Level Security for all exposed tables. Enforce owner, branch and individual permissions on reads, writes, views, functions, file access and realtime events. Prevent self-promotion, branch reassignment and direct ledger edits. Validate authorization on every sensitive operation. Store therapist images in private Storage with scoped access, file type and size checks, and temporary signed URLs.
- [ ] 4. Use database transactions for booking conflicts, session completion with stock use, checkout with payment and retail stock, transfers and refunds. Apply database-level overlap protection or locking. Make retries idempotent. Roll back incomplete operations. Derive dashboard reports from the same committed transactions. Keep audit events append-only for application users.
- [ ] 5. Replace the demo adapter with Supabase. Subscribe to authorized changes and refresh affected reports, stock and availability. Requery after reconnect. Show last sync, stale-data and failure indicators. Disable checkout when confirmation is impossible and reconcile uncertain requests by operation ID before retrying. Never silently fall back to sample data.
- [ ] 6. Test with separate sessions for the owner, all three receptionists and a staff account. Attempt cross-branch reads and writes via direct API requests and altered URLs. Verify private photo isolation, staff restrictions, disabled accounts and anonymous access denial. Race two bookings and two payment retries. Confirm only one succeeds per operation. Run the acceptance scenario with the owner dashboard open on a second device or browser.
- [ ] 7. Deliver .env.example without secrets, ordered SQL files, a Supabase setup guide, private owner setup, backup and rollback steps, test results, and a Vercel deployment checklist. Clearly separate local verification from live verification. Do not reset an existing database, deploy publicly or send real SMS during testing.
