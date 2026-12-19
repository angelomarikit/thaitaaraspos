-- Row Level Security for POS tables. Website cms_* policies are not changed.

create or replace function public.pos_account_id()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select a.id
  from public.pos_identity i
  join public.pos_accounts a on a.username = i.username
  where i.auth_user_id = auth.uid()
    and a.active
  limit 1;
$$;

create or replace function public.pos_account_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select a.role from public.pos_accounts a where a.id = public.pos_account_id();
$$;

create or replace function public.pos_account_branch()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select a.branch_id from public.pos_accounts a where a.id = public.pos_account_id();
$$;

create or replace function public.pos_account_therapist()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select a.therapist_id from public.pos_accounts a where a.id = public.pos_account_id();
$$;

create or replace function public.pos_can_see_branch(p_branch_id text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.pos_account_role() = 'owner'
    or (public.pos_account_branch() is not null and public.pos_account_branch() = p_branch_id);
$$;

revoke all on function public.pos_account_id() from public;
revoke all on function public.pos_account_role() from public;
revoke all on function public.pos_account_branch() from public;
revoke all on function public.pos_account_therapist() from public;
revoke all on function public.pos_can_see_branch(text) from public;
grant execute on function public.pos_account_id() to authenticated;
grant execute on function public.pos_account_role() to authenticated;
grant execute on function public.pos_account_branch() to authenticated;
grant execute on function public.pos_account_therapist() to authenticated;
grant execute on function public.pos_can_see_branch(text) to authenticated;

do $$
declare
  t text;
begin
  foreach t in array array[
    'pos_branches','pos_accounts','pos_therapists','pos_schedules','pos_exceptions','pos_rooms',
    'pos_customers','pos_services','pos_service_branches','pos_products','pos_recipes','pos_bookings',
    'pos_sessions','pos_tickets','pos_ticket_lines','pos_payments','pos_refunds','pos_stock',
    'pos_stock_movements','pos_transfers','pos_shifts','pos_expenses','pos_attendance',
    'pos_commission_rules','pos_commission_adjustments','pos_notification_preferences',
    'pos_sms_templates','pos_sms_queue','pos_audit_events','pos_operations',
    'pos_queue','pos_clearances'
  ]
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
    execute format('grant select on table public.%I to authenticated', t);
  end loop;
end $$;

alter table public.pos_identity enable row level security;
alter table public.pos_login_attempts enable row level security;
alter table public.pos_receipt_counters enable row level security;
revoke all on table public.pos_identity from anon, authenticated;
revoke all on table public.pos_login_attempts from anon, authenticated;
revoke all on table public.pos_receipt_counters from anon, authenticated;

-- No direct ledger writes. Mutations go through security definer functions.
-- Reads are scoped below.

drop policy if exists pos_branches_read on public.pos_branches;
create policy pos_branches_read on public.pos_branches for select to authenticated
  using (public.pos_account_id() is not null and pos_enabled);

drop policy if exists pos_accounts_read on public.pos_accounts;
create policy pos_accounts_read on public.pos_accounts for select to authenticated
  using (
    public.pos_account_role() = 'owner'
    or id = public.pos_account_id()
  );

drop policy if exists pos_therapists_read on public.pos_therapists;
create policy pos_therapists_read on public.pos_therapists for select to authenticated
  using (
    public.pos_can_see_branch(branch_id)
    and (public.pos_account_role() <> 'staff' or id = public.pos_account_therapist())
  );

drop policy if exists pos_schedules_read on public.pos_schedules;
create policy pos_schedules_read on public.pos_schedules for select to authenticated
  using (
    public.pos_can_see_branch(branch_id)
    and (public.pos_account_role() <> 'staff' or therapist_id = public.pos_account_therapist())
  );

drop policy if exists pos_exceptions_read on public.pos_exceptions;
create policy pos_exceptions_read on public.pos_exceptions for select to authenticated
  using (public.pos_can_see_branch(branch_id) and public.pos_account_role() <> 'staff');

drop policy if exists pos_rooms_read on public.pos_rooms;
create policy pos_rooms_read on public.pos_rooms for select to authenticated
  using (public.pos_can_see_branch(branch_id));

drop policy if exists pos_customers_read on public.pos_customers;
create policy pos_customers_read on public.pos_customers for select to authenticated
  using (
    public.pos_account_role() = 'owner'
    or (
      public.pos_account_role() = 'receptionist'
      and exists (
        select 1 from public.pos_bookings b
        where b.customer_id = pos_customers.id and b.branch_id = public.pos_account_branch()
      )
    )
  );

drop policy if exists pos_services_read on public.pos_services;
create policy pos_services_read on public.pos_services for select to authenticated
  using (public.pos_account_id() is not null);

drop policy if exists pos_service_branches_read on public.pos_service_branches;
create policy pos_service_branches_read on public.pos_service_branches for select to authenticated
  using (public.pos_can_see_branch(branch_id) or public.pos_account_role() = 'owner');

drop policy if exists pos_products_read on public.pos_products;
create policy pos_products_read on public.pos_products for select to authenticated
  using (public.pos_account_role() in ('owner', 'receptionist'));

drop policy if exists pos_recipes_read on public.pos_recipes;
create policy pos_recipes_read on public.pos_recipes for select to authenticated
  using (public.pos_account_role() in ('owner', 'receptionist'));

drop policy if exists pos_bookings_read on public.pos_bookings;
create policy pos_bookings_read on public.pos_bookings for select to authenticated
  using (
    public.pos_can_see_branch(branch_id)
    and (public.pos_account_role() <> 'staff' or therapist_id = public.pos_account_therapist())
  );

drop policy if exists pos_sessions_read on public.pos_sessions;
create policy pos_sessions_read on public.pos_sessions for select to authenticated
  using (
    public.pos_can_see_branch(branch_id)
    and (public.pos_account_role() <> 'staff' or therapist_id = public.pos_account_therapist())
  );

drop policy if exists pos_tickets_read on public.pos_tickets;
create policy pos_tickets_read on public.pos_tickets for select to authenticated
  using (public.pos_account_role() <> 'staff' and public.pos_can_see_branch(branch_id));

drop policy if exists pos_ticket_lines_read on public.pos_ticket_lines;
create policy pos_ticket_lines_read on public.pos_ticket_lines for select to authenticated
  using (public.pos_account_role() <> 'staff' and public.pos_can_see_branch(branch_id));

drop policy if exists pos_payments_read on public.pos_payments;
create policy pos_payments_read on public.pos_payments for select to authenticated
  using (public.pos_account_role() <> 'staff' and public.pos_can_see_branch(branch_id));

drop policy if exists pos_refunds_read on public.pos_refunds;
create policy pos_refunds_read on public.pos_refunds for select to authenticated
  using (public.pos_account_role() <> 'staff' and public.pos_can_see_branch(branch_id));

drop policy if exists pos_stock_read on public.pos_stock;
create policy pos_stock_read on public.pos_stock for select to authenticated
  using (public.pos_account_role() <> 'staff' and public.pos_can_see_branch(branch_id));

drop policy if exists pos_movements_read on public.pos_stock_movements;
create policy pos_movements_read on public.pos_stock_movements for select to authenticated
  using (public.pos_account_role() <> 'staff' and public.pos_can_see_branch(branch_id));

drop policy if exists pos_transfers_read on public.pos_transfers;
create policy pos_transfers_read on public.pos_transfers for select to authenticated
  using (
    public.pos_account_role() = 'owner'
    or public.pos_account_branch() in (from_branch_id, to_branch_id)
  );

drop policy if exists pos_shifts_read on public.pos_shifts;
create policy pos_shifts_read on public.pos_shifts for select to authenticated
  using (public.pos_account_role() = 'owner' or account_id = public.pos_account_id());

drop policy if exists pos_expenses_read on public.pos_expenses;
create policy pos_expenses_read on public.pos_expenses for select to authenticated
  using (public.pos_account_role() <> 'staff' and public.pos_can_see_branch(branch_id));

drop policy if exists pos_attendance_read on public.pos_attendance;
create policy pos_attendance_read on public.pos_attendance for select to authenticated
  using (public.pos_account_role() = 'owner' or account_id = public.pos_account_id());

drop policy if exists pos_commission_rules_read on public.pos_commission_rules;
create policy pos_commission_rules_read on public.pos_commission_rules for select to authenticated
  using (public.pos_account_role() = 'owner');

drop policy if exists pos_commission_adjustments_read on public.pos_commission_adjustments;
create policy pos_commission_adjustments_read on public.pos_commission_adjustments for select to authenticated
  using (public.pos_account_role() = 'owner' or public.pos_can_see_branch(branch_id));

drop policy if exists pos_notification_read on public.pos_notification_preferences;
create policy pos_notification_read on public.pos_notification_preferences for select to authenticated
  using (public.pos_account_role() in ('owner', 'receptionist'));

drop policy if exists pos_sms_templates_read on public.pos_sms_templates;
create policy pos_sms_templates_read on public.pos_sms_templates for select to authenticated
  using (public.pos_account_role() in ('owner', 'receptionist'));

drop policy if exists pos_sms_queue_read on public.pos_sms_queue;
create policy pos_sms_queue_read on public.pos_sms_queue for select to authenticated
  using (public.pos_account_role() <> 'staff' and public.pos_can_see_branch(branch_id));

drop policy if exists pos_audit_read on public.pos_audit_events;
create policy pos_audit_read on public.pos_audit_events for select to authenticated
  using (
    public.pos_account_role() = 'owner'
    or (public.pos_account_role() = 'receptionist' and branch_id = public.pos_account_branch())
  );

drop policy if exists pos_queue_read on public.pos_queue;
create policy pos_queue_read on public.pos_queue for select to authenticated
  using (public.pos_account_role() <> 'staff' and public.pos_can_see_branch(branch_id));

drop policy if exists pos_clearances_read on public.pos_clearances;
create policy pos_clearances_read on public.pos_clearances for select to authenticated
  using (public.pos_account_role() <> 'staff' and public.pos_can_see_branch(branch_id));

drop policy if exists pos_operations_read on public.pos_operations;
create policy pos_operations_read on public.pos_operations for select to authenticated
  using (account_id = public.pos_account_id() or public.pos_account_role() = 'owner');

-- Audit rows are append-only for application users. No update or delete grants.
revoke update, delete on table public.pos_audit_events from anon, authenticated;
