-- Allow the Supabase service role to maintain POS rows through the server and scripts.
-- RLS stays enabled for authenticated users; service_role bypasses RLS when granted.

grant usage on schema public to service_role;

grant execute on function public.pos_account_id() to service_role;
grant execute on function public.pos_account_role() to service_role;
grant execute on function public.pos_account_branch() to service_role;
grant execute on function public.pos_account_therapist() to service_role;
grant execute on function public.pos_can_see_branch(text) to service_role;

do $$
declare
  t text;
begin
  foreach t in array array[
    'pos_branches', 'pos_accounts', 'pos_identity', 'pos_login_attempts', 'pos_therapists',
    'pos_schedules', 'pos_exceptions', 'pos_rooms', 'pos_customers', 'pos_services',
    'pos_service_branches', 'pos_products', 'pos_recipes', 'pos_bookings', 'pos_sessions',
    'pos_tickets', 'pos_ticket_lines', 'pos_payments', 'pos_refunds', 'pos_stock',
    'pos_stock_movements', 'pos_transfers', 'pos_shifts', 'pos_expenses', 'pos_attendance',
    'pos_commission_rules', 'pos_commission_adjustments', 'pos_notification_preferences',
    'pos_sms_templates', 'pos_sms_queue', 'pos_audit_events', 'pos_operations',
    'pos_queue', 'pos_clearances', 'pos_receipt_counters'
  ]
  loop
    execute format('grant all on table public.%I to service_role', t);
  end loop;
end $$;