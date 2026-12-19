# Thai Taaras POS | Supabase setup

This POS app is separate from the public website and CMS in `C:\thai massage`. POS tables use the `pos_` prefix. Do not edit, reset, or reseed `cms_*` tables.

## What this machine could verify

Local checks can confirm the SQL files, the server routes, and that the app refuses to load sample data when neither Supabase nor `NEXT_PUBLIC_POS_DEMO=1` is set.

This machine does not have Docker or `psql`. Local Supabase was not started. The website project was not written to. Live Auth, RLS, storage, race, and two-device checks remain unverified until a test project is available.

## Environment

Copy `.env.example` to `.env.local`.

| Name | Where it may appear |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Browser and server |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Browser and server |
| `SUPABASE_SERVICE_ROLE_KEY` | Server only |
| `NEXT_PUBLIC_POS_DEMO=1` | Development demo only |

Production must leave `NEXT_PUBLIC_POS_DEMO` empty. If Supabase keys are missing, the app shows a configuration error. It does not load sample data.

## Apply order

Use a new test project, or add these files to the shared project only after a backup. Do not reset the database.

1. `supabase/migrations/001_pos_schema.sql`
2. `supabase/migrations/002_pos_rls.sql`
3. `supabase/migrations/003_pos_transactions.sql`
4. `supabase/migrations/004_pos_storage.sql`
5. `supabase/migrations/005_pos_realtime.sql`
6. `supabase/migrations/006_pos_guards.sql`
7. `supabase/seed/pos_branches.sql`

`supabase/fixtures/pos_test_day.sql` is for a test project only. Do not run it on the production website project.

## Private owner setup

1. Apply the migrations and the branch seed.
2. Set `POS_OWNER_USERNAME` and `POS_OWNER_PASSWORD` in the private shell. Do not put the password in git.
3. Run `npx tsx scripts/bootstrap-owner.ts`.
4. The script refuses to create a second active owner. It does not print the password.
5. Reception and staff accounts are created later by the owner. Each of those accounts needs a branch.

## Initial live accounts (owner + branch staff)

When the Supabase CLI cannot run SQL on your machine, use the generator and the dashboard SQL Editor:

1. Apply `007_pos_service_grants.sql` if POS table writes from the server return `permission denied`.
2. Set `POS_ADMIN_PASSWORD` and `POS_STAFF_PASSWORD` in the shell only.
3. Run `npx tsx scripts/generate-provision-sql.ts`.
4. Open `supabase/scripts/generated-live-accounts.sql` in the Supabase SQL Editor for the POS project and run it once.
5. Sign in at `/pos/login` with the username (lowercase email) and password.

Staff rows include a therapist link at the same branch so RLS and `/pos/my-day` stay scoped correctly.

Development-only shortcut after grants exist:

1. Set `POS_PROVISION_SECRET` in `.env.local`.
2. Run `npx tsx scripts/provision-initial-accounts.ts` while `next dev` is running.

Usernames are stored lowercase. Login looks up the private `pos_identity` row on the server, then signs in with Supabase Auth. The browser never receives the service role key. Failed sign-in returns a generic error, except an inactive account after a correct password.

## Backup and rollback

Before applying POS SQL to a shared project:

1. Export a database backup from the Supabase dashboard.
2. Confirm the backup includes `cms_*` tables.
3. Apply only the `pos_` files above.

Rollback of POS objects, after confirming the website still works:

1. Restore the backup, or
2. Drop only `pos_*` tables, `pos_*` functions, and the `pos-therapist-photos` bucket.

Do not drop `cms_*` tables as part of a POS rollback.

## Vercel checklist

1. Set the three Supabase variables. Keep the service role server-only.
2. Leave `NEXT_PUBLIC_POS_DEMO` unset.
3. Confirm `/pos/login` does not show the demo banner.
4. Confirm a missing key shows the configuration error instead of sample sales.
5. Do not deploy until the live checks below have been run on a test project.
6. Do not send real SMS. The preview queue stays local to POS tables.

## Live checks still required

These were not run here:

- Apply the migrations to a test database
- Bootstrap the owner and sign in as owner, three receptionists, and staff
- Cross-branch reads and writes through the API and altered URLs
- Private photo isolation and signed URLs
- Disabled account and anonymous denial
- Two overlapping bookings and two payment retries
- Acceptance scenario with the owner dashboard open on a second device
