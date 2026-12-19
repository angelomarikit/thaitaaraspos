-- Publish POS tables for authorized realtime. RLS still filters each subscriber.
-- cms_* tables are not added or removed.

do $$
declare
  t text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    raise notice 'supabase_realtime publication is missing; skip POS realtime publication.';
    return;
  end if;
  foreach t in array array[
    'pos_bookings', 'pos_sessions', 'pos_rooms', 'pos_therapists', 'pos_stock',
    'pos_payments', 'pos_refunds', 'pos_transfers', 'pos_audit_events'
  ]
  loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception
      when duplicate_object then
        null;
    end;
  end loop;
end $$;
