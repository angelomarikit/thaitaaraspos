-- Thai Taaras POS schema.
-- Additive only. Does not create, alter, or drop cms_* website tables.
-- Safe to run on the shared Supabase project after the CMS migrations.
-- Do not reset the project. Do not edit cms_* tables.

create extension if not exists pgcrypto with schema extensions;
create extension if not exists btree_gist with schema extensions;

set search_path = public, extensions;

create table if not exists public.pos_branches (
  id text primary key,
  code text not null unique check (code in ('LB', 'MV', 'BAY')),
  website_branch_id text not null unique,
  name text not null,
  address text not null,
  pos_enabled boolean not null default true,
  stock_snapshot text not null default 'unavailable' check (stock_snapshot in ('ready', 'unavailable'))
);

create table if not exists public.pos_accounts (
  id text primary key,
  username text not null,
  display_name text not null,
  role text not null check (role in ('owner', 'receptionist', 'staff')),
  branch_id text references public.pos_branches (id),
  therapist_id text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint pos_accounts_username_normalized check (username = lower(username) and username = btrim(username)),
  constraint pos_accounts_branch_required check (
    (role = 'owner' and branch_id is null) or (role <> 'owner' and branch_id is not null)
  )
);

create unique index if not exists pos_accounts_username_uidx on public.pos_accounts (username);
create unique index if not exists pos_accounts_one_active_owner
  on public.pos_accounts ((role))
  where role = 'owner' and active;

-- Private identity map. No grants to anon or authenticated.
create table if not exists public.pos_identity (
  username text primary key references public.pos_accounts (username),
  auth_user_id uuid not null unique references auth.users (id),
  auth_email text not null unique
);

create table if not exists public.pos_login_attempts (
  id bigint generated always as identity primary key,
  username text not null,
  attempted_at timestamptz not null default now(),
  succeeded boolean not null
);

create index if not exists pos_login_attempts_user_time on public.pos_login_attempts (username, attempted_at desc);

create table if not exists public.pos_therapists (
  id text primary key,
  branch_id text not null references public.pos_branches (id),
  name text not null,
  skills text[] not null default '{}',
  photo_path text,
  status text not null default 'off_duty',
  status_reason text,
  room_name text,
  next_booking_at timestamptz,
  account_id text references public.pos_accounts (id),
  archived boolean not null default false,
  manual_unavailable boolean not null default false,
  unavailable_until timestamptz
);

create table if not exists public.pos_schedules (
  id text primary key,
  therapist_id text not null references public.pos_therapists (id),
  branch_id text not null references public.pos_branches (id),
  label text not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  kind text not null check (kind in ('shift', 'break', 'leave')),
  constraint pos_schedules_order check (ends_at > starts_at)
);

create table if not exists public.pos_exceptions (
  id text primary key,
  therapist_id text not null references public.pos_therapists (id),
  branch_id text not null references public.pos_branches (id),
  reason text not null,
  starts_at timestamptz not null,
  ends_at timestamptz,
  created_by text not null references public.pos_accounts (id)
);

create table if not exists public.pos_rooms (
  id text primary key,
  branch_id text not null references public.pos_branches (id),
  name text not null,
  kind text not null check (kind in ('room', 'bed')),
  status text not null check (status in ('ready', 'occupied', 'cleaning'))
);

create table if not exists public.pos_customers (
  id text primary key,
  name text not null,
  phone text not null,
  guest boolean not null default true,
  sms_consent text not null default 'unknown' check (sms_consent in ('unknown', 'granted', 'denied'))
);

create table if not exists public.pos_services (
  id text primary key,
  name text not null,
  category text not null,
  duration_minutes integer not null check (duration_minutes >= 0),
  duration_label text not null,
  price_centavos integer check (price_centavos is null or price_centavos >= 0),
  source text not null check (source in ('website', 'sample')),
  sample boolean not null,
  active boolean not null default true,
  kind text not null check (kind in ('service', 'addon')),
  cleaning_buffer_minutes integer not null default 10 check (cleaning_buffer_minutes >= 0)
);

create table if not exists public.pos_service_branches (
  service_id text not null references public.pos_services (id),
  branch_id text not null references public.pos_branches (id),
  primary key (service_id, branch_id)
);

create table if not exists public.pos_products (
  id text primary key,
  name text not null,
  unit text not null,
  price_centavos integer check (price_centavos is null or price_centavos >= 0),
  kind text not null check (kind in ('retail', 'consumable')),
  active boolean not null default true
);

create table if not exists public.pos_recipes (
  service_id text not null references public.pos_services (id),
  product_id text not null references public.pos_products (id),
  quantity integer not null check (quantity > 0),
  primary key (service_id, product_id)
);

create table if not exists public.pos_bookings (
  id text primary key,
  branch_id text not null references public.pos_branches (id),
  customer_id text not null references public.pos_customers (id),
  service_id text not null references public.pos_services (id),
  therapist_id text not null references public.pos_therapists (id),
  room_id text references public.pos_rooms (id),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status text not null check (status in ('booked', 'checked_in', 'cancelled', 'no_show', 'waitlist')),
  needs_reassignment boolean not null default false,
  constraint pos_bookings_order check (ends_at > starts_at)
);

alter table public.pos_bookings drop constraint if exists pos_bookings_therapist_overlap;
alter table public.pos_bookings add constraint pos_bookings_therapist_overlap
  exclude using gist (
    therapist_id with =,
    tstzrange(starts_at, ends_at, '[)') with &&
  ) where (status in ('booked', 'checked_in'));

alter table public.pos_bookings drop constraint if exists pos_bookings_room_overlap;
alter table public.pos_bookings add constraint pos_bookings_room_overlap
  exclude using gist (
    room_id with =,
    tstzrange(starts_at, ends_at, '[)') with &&
  ) where (status in ('booked', 'checked_in') and room_id is not null);

create table if not exists public.pos_sessions (
  id text primary key,
  branch_id text not null references public.pos_branches (id),
  booking_id text references public.pos_bookings (id),
  customer_id text not null references public.pos_customers (id),
  service_id text not null references public.pos_services (id),
  therapist_id text not null references public.pos_therapists (id),
  room_id text references public.pos_rooms (id),
  status text not null check (status in ('in_session', 'finished')),
  payment_status text not null check (payment_status in ('unpaid', 'paid')),
  started_at timestamptz not null,
  ends_at timestamptz not null,
  finished_at timestamptz,
  price_centavos integer,
  recipe jsonb not null default '[]'::jsonb,
  supplies_posted boolean not null default false,
  interrupted boolean not null default false
);

create unique index if not exists pos_sessions_one_live_therapist
  on public.pos_sessions (therapist_id)
  where status = 'in_session';

create table if not exists public.pos_tickets (
  id text primary key,
  branch_id text not null references public.pos_branches (id),
  receipt_no text not null unique,
  operation_id text not null unique,
  discount_centavos integer not null default 0 check (discount_centavos >= 0),
  amount_centavos integer not null check (amount_centavos >= 0),
  created_at timestamptz not null default now()
);

create table if not exists public.pos_ticket_lines (
  id text primary key,
  ticket_id text not null references public.pos_tickets (id),
  branch_id text not null references public.pos_branches (id),
  kind text not null check (kind in ('service', 'addon', 'retail')),
  item_id text not null,
  quantity integer not null check (quantity > 0),
  unit_price_centavos integer not null check (unit_price_centavos >= 0),
  session_id text references public.pos_sessions (id)
);

create table if not exists public.pos_payments (
  id text primary key,
  ticket_id text not null unique references public.pos_tickets (id),
  branch_id text not null references public.pos_branches (id),
  receipt_no text not null unique,
  operation_id text not null unique,
  amount_centavos integer not null,
  discount_centavos integer not null,
  method text not null check (method in ('cash', 'gcash', 'maya', 'card')),
  status text not null check (status in ('paid', 'void', 'unpaid')),
  paid_at timestamptz not null,
  service_label text not null,
  reference text,
  tendered_centavos integer,
  change_centavos integer,
  service_id text,
  therapist_id text,
  session_ids text[] not null default '{}'
);

create table if not exists public.pos_refunds (
  id text primary key,
  payment_id text not null references public.pos_payments (id),
  branch_id text not null references public.pos_branches (id),
  amount_centavos integer not null check (amount_centavos > 0),
  posted_at timestamptz not null,
  reason text not null,
  approved_by text not null references public.pos_accounts (id),
  restock_retail boolean not null default false
);

create table if not exists public.pos_stock (
  id text primary key,
  branch_id text not null references public.pos_branches (id),
  product_id text not null references public.pos_products (id),
  on_hand integer,
  unit text not null,
  threshold integer not null default 0,
  unique (branch_id, product_id)
);

create table if not exists public.pos_stock_movements (
  id text primary key,
  branch_id text not null references public.pos_branches (id),
  product_id text not null references public.pos_products (id),
  quantity integer not null,
  unit text not null,
  reason text not null,
  at timestamptz not null,
  actor_account_id text not null references public.pos_accounts (id),
  kind text not null,
  source_id text
);

create table if not exists public.pos_transfers (
  id text primary key,
  from_branch_id text not null references public.pos_branches (id),
  to_branch_id text not null references public.pos_branches (id),
  product_id text not null references public.pos_products (id),
  quantity integer not null check (quantity > 0),
  status text not null check (status in ('draft', 'in_transit', 'received')),
  unit text not null,
  reason text not null,
  dispatched_at timestamptz,
  received_at timestamptz,
  dispatched_by text references public.pos_accounts (id),
  received_by text references public.pos_accounts (id),
  constraint pos_transfers_distinct check (from_branch_id <> to_branch_id)
);

create table if not exists public.pos_shifts (
  id text primary key,
  account_id text not null references public.pos_accounts (id),
  branch_id text references public.pos_branches (id),
  label text not null,
  started_at timestamptz not null,
  status text not null check (status in ('open', 'closed')),
  opening_float_centavos integer not null default 0,
  counted_cash_centavos integer,
  closed_at timestamptz
);

create table if not exists public.pos_expenses (
  id text primary key,
  branch_id text not null references public.pos_branches (id),
  shift_id text references public.pos_shifts (id),
  amount_centavos integer not null check (amount_centavos > 0),
  reason text not null,
  status text not null check (status in ('pending', 'approved', 'rejected')),
  at timestamptz not null,
  actor_account_id text not null references public.pos_accounts (id),
  approved_by text references public.pos_accounts (id)
);

create table if not exists public.pos_attendance (
  id text primary key,
  account_id text not null references public.pos_accounts (id),
  branch_id text references public.pos_branches (id),
  kind text not null check (kind in ('in', 'out', 'break_start', 'break_end')),
  at timestamptz not null,
  approved boolean not null default false
);

create table if not exists public.pos_commission_rules (
  id text primary key,
  branch_id text references public.pos_branches (id),
  service_id text references public.pos_services (id),
  rate_bps integer check (rate_bps is null or (rate_bps >= 0 and rate_bps <= 10000))
);

create table if not exists public.pos_commission_adjustments (
  id text primary key,
  branch_id text not null references public.pos_branches (id),
  therapist_id text not null references public.pos_therapists (id),
  amount_centavos integer not null,
  reason text not null,
  status text not null check (status in ('pending', 'approved')),
  at timestamptz not null,
  actor_account_id text not null references public.pos_accounts (id),
  approved_by text references public.pos_accounts (id)
);

create table if not exists public.pos_notification_preferences (
  customer_id text primary key references public.pos_customers (id),
  sms_consent text not null check (sms_consent in ('unknown', 'granted', 'denied')),
  updated_at timestamptz not null default now()
);

create table if not exists public.pos_sms_templates (
  id text primary key,
  name text not null,
  body text not null
);

create table if not exists public.pos_sms_queue (
  id text primary key,
  branch_id text not null references public.pos_branches (id),
  customer_id text not null references public.pos_customers (id),
  template_id text not null references public.pos_sms_templates (id),
  body text not null,
  consent text not null,
  status text not null default 'preview' check (status = 'preview'),
  at timestamptz not null
);

create table if not exists public.pos_audit_events (
  id text primary key,
  branch_id text references public.pos_branches (id),
  at timestamptz not null default now(),
  actor_account_id text not null references public.pos_accounts (id),
  action text not null,
  detail text not null
);

create table if not exists public.pos_operations (
  operation_id text primary key,
  account_id text not null references public.pos_accounts (id),
  name text not null,
  result jsonb not null,
  created_at timestamptz not null default now()
);

create table if not exists public.pos_queue (
  id text primary key,
  branch_id text not null references public.pos_branches (id),
  customer_id text not null references public.pos_customers (id),
  estimated_wait_minutes integer not null default 0,
  created_at timestamptz not null default now(),
  service_id text references public.pos_services (id),
  status text not null default 'waiting' check (status = 'waiting')
);

create table if not exists public.pos_clearances (
  id text primary key,
  branch_id text not null references public.pos_branches (id),
  product_id text not null references public.pos_products (id),
  session_id text references public.pos_sessions (id),
  actual_quantity integer not null,
  note text not null,
  at timestamptz not null,
  actor_account_id text not null references public.pos_accounts (id),
  used boolean not null default false
);

create table if not exists public.pos_receipt_counters (
  branch_id text not null references public.pos_branches (id),
  day_key text not null,
  last_no integer not null default 0,
  primary key (branch_id, day_key)
);

create index if not exists pos_bookings_branch_start on public.pos_bookings (branch_id, starts_at);
create index if not exists pos_sessions_branch_status on public.pos_sessions (branch_id, status);
create index if not exists pos_payments_branch_paid on public.pos_payments (branch_id, paid_at);
create index if not exists pos_refunds_branch_posted on public.pos_refunds (branch_id, posted_at);
create index if not exists pos_stock_branch on public.pos_stock (branch_id);
create index if not exists pos_audit_at on public.pos_audit_events (at desc);
create index if not exists pos_therapists_branch on public.pos_therapists (branch_id);

create or replace function public.pos_same_branch()
returns trigger
language plpgsql
as $$
declare
  therapist_branch text;
  room_branch text;
begin
  if tg_table_name in ('pos_bookings', 'pos_sessions') then
    select branch_id into therapist_branch from public.pos_therapists where id = new.therapist_id;
    if therapist_branch is distinct from new.branch_id then
      raise exception 'Therapist belongs to another branch';
    end if;
    if new.room_id is not null then
      select branch_id into room_branch from public.pos_rooms where id = new.room_id;
      if room_branch is distinct from new.branch_id then
        raise exception 'Room belongs to another branch';
      end if;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists pos_bookings_branch on public.pos_bookings;
create trigger pos_bookings_branch before insert or update on public.pos_bookings
for each row execute function public.pos_same_branch();

drop trigger if exists pos_sessions_branch on public.pos_sessions;
create trigger pos_sessions_branch before insert or update on public.pos_sessions
for each row execute function public.pos_same_branch();
