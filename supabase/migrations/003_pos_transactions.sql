-- Database transactions for booking conflicts, session completion, checkout,
-- transfers, and refunds. Application users cannot edit ledger tables directly.
-- Website cms_* objects are not referenced.

create or replace function public.pos_require_account()
returns public.pos_accounts
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  account public.pos_accounts;
begin
  select * into account from public.pos_accounts where id = public.pos_account_id();
  if account.id is null then
    raise exception 'Sign in before changing records.';
  end if;
  return account;
end;
$$;

create or replace function public.pos_branch_allowed(p_branch_id text)
returns void
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  account public.pos_accounts;
begin
  account := public.pos_require_account();
  if account.role = 'staff' then
    raise exception 'Staff accounts cannot change branch records.';
  end if;
  if account.role <> 'owner' and account.branch_id is distinct from p_branch_id then
    raise exception 'That branch is outside this account.';
  end if;
end;
$$;

create or replace function public.pos_audit(p_branch_id text, p_action text, p_detail text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.pos_audit_events (id, branch_id, actor_account_id, action, detail)
  values (
    'act-' || replace(gen_random_uuid()::text, '-', ''),
    p_branch_id,
    public.pos_account_id(),
    p_action,
    p_detail
  );
end;
$$;

create or replace function public.pos_next_receipt(p_branch_id text, p_at timestamptz)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  code text;
  day_key text;
  next_no integer;
begin
  select b.code into code from public.pos_branches b where b.id = p_branch_id;
  day_key := to_char(p_at at time zone 'Asia/Manila', 'YYYYMMDD');
  insert into public.pos_receipt_counters (branch_id, day_key, last_no)
  values (p_branch_id, day_key, 1)
  on conflict (branch_id, day_key)
  do update set last_no = public.pos_receipt_counters.last_no + 1
  returning last_no into next_no;
  return code || '-' || day_key || '-' || lpad(next_no::text, 4, '0');
end;
$$;

create or replace function public.pos_replay(p_operation_id text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  stored jsonb;
begin
  select result into stored
  from public.pos_operations
  where operation_id = p_operation_id
    and account_id = public.pos_account_id();
  return stored;
end;
$$;

create or replace function public.pos_remember(p_operation_id text, p_name text, p_result jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.pos_operations (operation_id, account_id, name, result)
  values (p_operation_id, public.pos_account_id(), p_name, p_result);
  return p_result;
exception
  when unique_violation then
    return public.pos_replay(p_operation_id);
end;
$$;

create or replace function public.pos_create_booking(p_operation_id text, p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  replay jsonb;
  account public.pos_accounts;
  branch_id text := p_payload->>'branchId';
  service public.pos_services;
  therapist public.pos_therapists;
  starts timestamptz := (p_payload->>'startsAt')::timestamptz;
  ends timestamptz;
  customer_id text := nullif(p_payload->>'customerId', '');
  booking_id text := 'book-' || replace(gen_random_uuid()::text, '-', '');
  room_id text := nullif(p_payload->>'roomId', '');
  result jsonb;
begin
  account := public.pos_require_account();
  replay := public.pos_replay(p_operation_id);
  if replay is not null then
    return replay;
  end if;
  perform public.pos_branch_allowed(branch_id);
  perform pg_advisory_xact_lock(hashtext(coalesce(p_payload->>'therapistId', branch_id)));

  select * into service from public.pos_services where id = p_payload->>'serviceId' and active;
  if service.id is null or service.kind = 'addon' or service.duration_minutes <= 0 then
    return jsonb_build_object('ok', false, 'error', 'Choose an active service for this branch.');
  end if;
  select * into therapist from public.pos_therapists where id = p_payload->>'therapistId';
  if therapist.id is null or therapist.branch_id is distinct from branch_id or therapist.archived then
    return jsonb_build_object('ok', false, 'error', 'That therapist is not on this branch.');
  end if;
  if therapist.manual_unavailable and (therapist.unavailable_until is null or starts < therapist.unavailable_until) then
    return jsonb_build_object('ok', false, 'error', therapist.name || ' is unavailable.');
  end if;
  ends := starts + make_interval(mins => service.duration_minutes);

  if not exists (
    select 1 from public.pos_schedules s
    where s.therapist_id = therapist.id and s.kind = 'shift' and s.starts_at <= starts and s.ends_at >= ends
  ) then
    return jsonb_build_object('ok', false, 'error', therapist.name || ' is off duty then. The time sits outside the shift.');
  end if;
  if exists (
    select 1 from public.pos_schedules s
    where s.therapist_id = therapist.id and s.kind in ('break', 'leave')
      and tstzrange(s.starts_at, s.ends_at, '[)') && tstzrange(starts, ends, '[)')
  ) then
    return jsonb_build_object('ok', false, 'error', therapist.name || ' is on a break or leave then.');
  end if;

  if customer_id is null then
    if length(btrim(coalesce(p_payload->>'customerName', ''))) = 0 then
      return jsonb_build_object('ok', false, 'error', 'Enter the guest name.');
    end if;
    customer_id := 'cust-' || replace(gen_random_uuid()::text, '-', '');
    insert into public.pos_customers (id, name, phone, guest, sms_consent)
    values (
      customer_id,
      btrim(p_payload->>'customerName'),
      coalesce(nullif(btrim(p_payload->>'customerPhone'), ''), 'No phone'),
      coalesce((p_payload->>'guest')::boolean, true),
      'unknown'
    );
  end if;

  begin
    insert into public.pos_bookings (
      id, branch_id, customer_id, service_id, therapist_id, room_id, starts_at, ends_at, status, needs_reassignment
    ) values (
      booking_id, branch_id, customer_id, service.id, therapist.id, room_id, starts, ends,
      case when coalesce((p_payload->>'waitlist')::boolean, false) then 'waitlist' else 'booked' end,
      false
    );
  exception
    when exclusion_violation then
      return jsonb_build_object('ok', false, 'error', therapist.name || ' is reserved in that interval.');
  end;

  perform public.pos_audit(branch_id, 'Created booking', therapist.name || ' · ' || service.name);
  result := jsonb_build_object('ok', true, 'data', jsonb_build_object('bookingId', booking_id));
  return public.pos_remember(p_operation_id, 'createBooking', result);
end;
$$;

create or replace function public.pos_reschedule_booking(p_operation_id text, p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  replay jsonb;
  booking public.pos_bookings;
  service public.pos_services;
  starts timestamptz := (p_payload->>'startsAt')::timestamptz;
  ends timestamptz;
  result jsonb;
begin
  perform public.pos_require_account();
  replay := public.pos_replay(p_operation_id);
  if replay is not null then
    return replay;
  end if;
  select * into booking from public.pos_bookings where id = p_payload->>'bookingId' for update;
  if booking.id is null or booking.status not in ('booked', 'waitlist') then
    return jsonb_build_object('ok', false, 'error', 'Only an open booking can be rescheduled.');
  end if;
  perform public.pos_branch_allowed(booking.branch_id);
  perform pg_advisory_xact_lock(hashtext(booking.therapist_id));
  select * into service from public.pos_services where id = booking.service_id;
  ends := starts + make_interval(mins => service.duration_minutes);
  begin
    update public.pos_bookings
      set starts_at = starts, ends_at = ends, status = 'booked', needs_reassignment = false
      where id = booking.id;
  exception
    when exclusion_violation then
      return jsonb_build_object('ok', false, 'error', 'That therapist or room is reserved in the new interval.');
  end;
  perform public.pos_audit(booking.branch_id, 'Rescheduled booking', booking.id);
  result := jsonb_build_object('ok', true, 'data', jsonb_build_object('bookingId', booking.id));
  return public.pos_remember(p_operation_id, 'rescheduleBooking', result);
end;
$$;

create or replace function public.pos_finish_session(p_operation_id text, p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  replay jsonb;
  account public.pos_accounts;
  session public.pos_sessions;
  line jsonb;
  stock public.pos_stock;
  qty integer;
  interrupted boolean := coalesce((p_payload->>'interrupted')::boolean, false);
  result jsonb;
begin
  account := public.pos_require_account();
  replay := public.pos_replay(p_operation_id);
  if replay is not null then
    return replay;
  end if;
  select * into session from public.pos_sessions where id = p_payload->>'sessionId' for update;
  if session.id is null or session.status <> 'in_session' then
    return jsonb_build_object('ok', false, 'error', 'Only a live session can be finished.');
  end if;
  if account.role = 'staff' then
    if account.therapist_id is distinct from session.therapist_id then
      return jsonb_build_object('ok', false, 'error', 'You can finish only your own session.');
    end if;
  else
    perform public.pos_branch_allowed(session.branch_id);
  end if;
  if session.supplies_posted then
    return jsonb_build_object('ok', false, 'error', 'Supplies for this session were already posted.');
  end if;
  if interrupted and p_payload->'actualUse' is null then
    return jsonb_build_object('ok', false, 'error', 'Enter the supplies actually used for an interrupted session.');
  end if;

  for line in select value from jsonb_array_elements(case when interrupted then p_payload->'actualUse' else session.recipe end)
  loop
    qty := coalesce((line->>'quantity')::integer, 0);
    if qty <= 0 then
      continue;
    end if;
    select * into stock from public.pos_stock
      where branch_id = session.branch_id and product_id = line->>'productId'
      for update;
    if stock.id is null or stock.on_hand is null then
      return jsonb_build_object('ok', false, 'error', 'A supply count is unavailable at this branch.');
    end if;
    if stock.on_hand < qty then
      return jsonb_build_object('ok', false, 'error', 'Not enough supply on hand to finish this session.');
    end if;
    update public.pos_stock set on_hand = on_hand - qty where id = stock.id;
    insert into public.pos_stock_movements (
      id, branch_id, product_id, quantity, unit, reason, at, actor_account_id, kind, source_id
    ) values (
      'mov-' || replace(gen_random_uuid()::text, '-', ''),
      session.branch_id, stock.product_id, -qty, stock.unit,
      case when interrupted then 'Actual use on an interrupted session' else 'Service supplies on completion' end,
      now(), account.id, 'usage', session.id
    );
  end loop;

  update public.pos_sessions
    set status = 'finished', payment_status = 'unpaid', finished_at = now(),
        supplies_posted = true, interrupted = interrupted,
        recipe = case when interrupted then p_payload->'actualUse' else recipe end
    where id = session.id;
  if session.room_id is not null then
    update public.pos_rooms set status = 'cleaning' where id = session.room_id;
  end if;
  update public.pos_therapists set status = 'available', room_name = null where id = session.therapist_id;
  perform public.pos_audit(session.branch_id, 'Finished session', 'Supplies were posted once. The service stays unpaid.');
  result := jsonb_build_object('ok', true, 'data', jsonb_build_object('sessionId', session.id));
  return public.pos_remember(p_operation_id, 'finishSession', result);
end;
$$;

create or replace function public.pos_take_payment(p_operation_id text, p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  replay jsonb;
  existing public.pos_payments;
  account public.pos_accounts;
  branch_id text := p_payload->>'branchId';
  session_id text;
  session public.pos_sessions;
  line jsonb;
  product public.pos_products;
  stock public.pos_stock;
  addon public.pos_services;
  subtotal integer := 0;
  discount integer := coalesce((p_payload->>'discountCentavos')::integer, 0);
  amount integer;
  method text := p_payload->>'method';
  tendered integer := nullif(p_payload->>'tenderedCentavos', '')::integer;
  change integer := 0;
  reference text := nullif(btrim(coalesce(p_payload->>'reference', '')), '');
  ticket_id text := 'tix-' || replace(gen_random_uuid()::text, '-', '');
  payment_id text := 'pay-' || replace(gen_random_uuid()::text, '-', '');
  receipt text;
  labels text := '';
  session_ids text[] := '{}';
  result jsonb;
begin
  account := public.pos_require_account();
  replay := public.pos_replay(p_operation_id);
  if replay is not null then
    return replay;
  end if;
  select * into existing from public.pos_payments where operation_id = p_operation_id;
  if existing.id is not null then
    result := jsonb_build_object('ok', true, 'data', jsonb_build_object(
      'paymentId', existing.id, 'receiptNo', existing.receipt_no, 'changeCentavos', coalesce(existing.change_centavos, 0)
    ));
    return public.pos_remember(p_operation_id, 'takePayment', result);
  end if;
  perform public.pos_branch_allowed(branch_id);
  if coalesce((p_payload->>'confirm')::boolean, false) is not true then
    return jsonb_build_object('ok', false, 'error', 'Confirm the payment before marking it paid.');
  end if;

  for session_id in select jsonb_array_elements_text(coalesce(p_payload->'sessionIds', '[]'::jsonb))
  loop
    select * into session from public.pos_sessions where id = session_id for update;
    if session.id is null then
      return jsonb_build_object('ok', false, 'error', 'A selected service was not found.');
    end if;
    if session.branch_id is distinct from branch_id then
      return jsonb_build_object('ok', false, 'error', 'Every service on the ticket must be from this branch.');
    end if;
    if session.status <> 'finished' or session.payment_status <> 'unpaid' then
      return jsonb_build_object('ok', false, 'error', 'Only a finished, unpaid service can be added to the ticket.');
    end if;
    if session.price_centavos is null then
      return jsonb_build_object('ok', false, 'error', 'A service on this ticket has no published price.');
    end if;
    subtotal := subtotal + session.price_centavos;
    session_ids := array_append(session_ids, session.id);
    labels := labels || case when labels = '' then '' else ', ' end || session.service_id;
  end loop;

  for line in select value from jsonb_array_elements(coalesce(p_payload->'productLines', '[]'::jsonb))
  loop
    select * into product from public.pos_products where id = line->>'productId';
    if product.id is null or not product.active or product.kind <> 'retail' or product.price_centavos is null then
      return jsonb_build_object('ok', false, 'error', 'Only a priced retail product can be sold from the cart.');
    end if;
    if coalesce((line->>'quantity')::integer, 0) <= 0 then
      return jsonb_build_object('ok', false, 'error', 'Enter a retail quantity.');
    end if;
    select * into stock from public.pos_stock
      where branch_id = branch_id and product_id = product.id for update;
    if stock.id is null or stock.on_hand is null then
      return jsonb_build_object('ok', false, 'error', product.name || ' has no count at this branch.');
    end if;
    if stock.on_hand < (line->>'quantity')::integer then
      return jsonb_build_object('ok', false, 'error', 'Not enough ' || product.name || ' on hand.');
    end if;
    subtotal := subtotal + product.price_centavos * (line->>'quantity')::integer;
    labels := labels || case when labels = '' then '' else ', ' end || product.name;
  end loop;

  for session_id in select jsonb_array_elements_text(coalesce(p_payload->'addonIds', '[]'::jsonb))
  loop
    select * into addon from public.pos_services where id = session_id;
    if addon.id is null or addon.kind <> 'addon' or not addon.active or addon.price_centavos is null then
      return jsonb_build_object('ok', false, 'error', 'That add-on is not available.');
    end if;
    subtotal := subtotal + addon.price_centavos;
    labels := labels || case when labels = '' then '' else ', ' end || addon.name;
  end loop;

  if subtotal <= 0 and coalesce(array_length(session_ids, 1), 0) = 0 then
    return jsonb_build_object('ok', false, 'error', 'Add a finished service, add-on, or retail item.');
  end if;
  if discount < 0 or discount > subtotal then
    return jsonb_build_object('ok', false, 'error', 'The discount must be between zero and the ticket total.');
  end if;
  amount := subtotal - discount;
  if method = 'cash' then
    if tendered is null or tendered < amount then
      return jsonb_build_object('ok', false, 'error', 'Enter cash tendered that covers the amount due.');
    end if;
    change := tendered - amount;
  elsif reference is null then
    return jsonb_build_object('ok', false, 'error', 'Enter the GCash, Maya, or card reference.');
  end if;

  receipt := public.pos_next_receipt(branch_id, now());
  insert into public.pos_tickets (id, branch_id, receipt_no, operation_id, discount_centavos, amount_centavos)
  values (ticket_id, branch_id, receipt, p_operation_id, discount, amount);

  foreach session_id in array session_ids
  loop
    select * into session from public.pos_sessions where id = session_id;
    insert into public.pos_ticket_lines (id, ticket_id, branch_id, kind, item_id, quantity, unit_price_centavos, session_id)
    values ('line-' || replace(gen_random_uuid()::text, '-', ''), ticket_id, branch_id, 'service', session.service_id, 1, session.price_centavos, session.id);
    update public.pos_sessions set payment_status = 'paid' where id = session.id;
  end loop;

  for line in select value from jsonb_array_elements(coalesce(p_payload->'productLines', '[]'::jsonb))
  loop
    select * into product from public.pos_products where id = line->>'productId';
    insert into public.pos_ticket_lines (id, ticket_id, branch_id, kind, item_id, quantity, unit_price_centavos)
    values ('line-' || replace(gen_random_uuid()::text, '-', ''), ticket_id, branch_id, 'retail', product.id, (line->>'quantity')::integer, product.price_centavos);
    update public.pos_stock set on_hand = on_hand - (line->>'quantity')::integer
      where branch_id = branch_id and product_id = product.id;
    insert into public.pos_stock_movements (
      id, branch_id, product_id, quantity, unit, reason, at, actor_account_id, kind, source_id
    ) values (
      'mov-' || replace(gen_random_uuid()::text, '-', ''), branch_id, product.id, -((line->>'quantity')::integer),
      product.unit, 'Retail sale ' || receipt, now(), account.id, 'retail', payment_id
    );
  end loop;

  insert into public.pos_payments (
    id, ticket_id, branch_id, receipt_no, operation_id, amount_centavos, discount_centavos, method, status,
    paid_at, service_label, reference, tendered_centavos, change_centavos, session_ids
  ) values (
    payment_id, ticket_id, branch_id, receipt, p_operation_id, amount, discount, method, 'paid',
    now(), coalesce(nullif(labels, ''), 'Ticket'), reference, tendered, change, session_ids
  );

  perform public.pos_audit(branch_id, 'Recorded payment', 'Receipt ' || receipt || '. Service supplies were not deducted again.');
  result := jsonb_build_object('ok', true, 'data', jsonb_build_object(
    'paymentId', payment_id, 'receiptNo', receipt, 'changeCentavos', change
  ));
  return public.pos_remember(p_operation_id, 'takePayment', result);
exception
  when unique_violation then
    select * into existing from public.pos_payments where operation_id = p_operation_id;
    if existing.id is not null then
      return jsonb_build_object('ok', true, 'data', jsonb_build_object(
        'paymentId', existing.id, 'receiptNo', existing.receipt_no, 'changeCentavos', coalesce(existing.change_centavos, 0)
      ));
    end if;
    raise;
end;
$$;

create or replace function public.pos_refund_payment(p_operation_id text, p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  replay jsonb;
  account public.pos_accounts;
  payment public.pos_payments;
  already integer;
  amount integer := (p_payload->>'amountCentavos')::integer;
  refund_id text := 'refund-' || replace(gen_random_uuid()::text, '-', '');
  line record;
  result jsonb;
begin
  account := public.pos_require_account();
  replay := public.pos_replay(p_operation_id);
  if replay is not null then
    return replay;
  end if;
  if account.role <> 'owner' then
    return jsonb_build_object('ok', false, 'error', 'Only the owner can do that.');
  end if;
  select * into payment from public.pos_payments where id = p_payload->>'paymentId' for update;
  if payment.id is null or payment.status <> 'paid' then
    return jsonb_build_object('ok', false, 'error', 'Only a paid ticket can be refunded.');
  end if;
  if length(btrim(coalesce(p_payload->>'reason', ''))) = 0 then
    return jsonb_build_object('ok', false, 'error', 'Enter the reason for the refund.');
  end if;
  select coalesce(sum(amount_centavos), 0) into already from public.pos_refunds where payment_id = payment.id;
  if amount is null or amount <= 0 or amount > payment.amount_centavos - already then
    return jsonb_build_object('ok', false, 'error', 'The refund must be within the amount still on the original payment.');
  end if;
  insert into public.pos_refunds (id, payment_id, branch_id, amount_centavos, posted_at, reason, approved_by, restock_retail)
  values (refund_id, payment.id, payment.branch_id, amount, now(), btrim(p_payload->>'reason'), account.id, coalesce((p_payload->>'restockRetail')::boolean, false));

  if coalesce((p_payload->>'restockRetail')::boolean, false) then
    if amount <> payment.amount_centavos - already then
      raise exception 'Return retail stock only when this refund closes the original payment.';
    end if;
    for line in
      select l.item_id, l.quantity, p.unit
      from public.pos_ticket_lines l
      join public.pos_products p on p.id = l.item_id
      where l.ticket_id = payment.ticket_id and l.kind = 'retail'
    loop
      update public.pos_stock set on_hand = coalesce(on_hand, 0) + line.quantity
        where branch_id = payment.branch_id and product_id = line.item_id;
      insert into public.pos_stock_movements (
        id, branch_id, product_id, quantity, unit, reason, at, actor_account_id, kind, source_id
      ) values (
        'mov-' || replace(gen_random_uuid()::text, '-', ''), payment.branch_id, line.item_id, line.quantity, line.unit,
        'Resalable return for ' || payment.receipt_no, now(), account.id, 'restock', payment.id
      );
    end loop;
  end if;

  perform public.pos_audit(payment.branch_id, 'Approved refund', 'Original receipt ' || payment.receipt_no || '. Approved by owner. Consumed supplies stay consumed.');
  result := jsonb_build_object('ok', true, 'data', jsonb_build_object('refundId', refund_id));
  return public.pos_remember(p_operation_id, 'refundPayment', result);
end;
$$;

create or replace function public.pos_void_payment(p_operation_id text, p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  replay jsonb;
  account public.pos_accounts;
  payment public.pos_payments;
  result jsonb;
begin
  account := public.pos_require_account();
  replay := public.pos_replay(p_operation_id);
  if replay is not null then
    return replay;
  end if;
  if account.role <> 'owner' then
    return jsonb_build_object('ok', false, 'error', 'Only the owner can do that.');
  end if;
  select * into payment from public.pos_payments where id = p_payload->>'paymentId' for update;
  if payment.id is null then
    return jsonb_build_object('ok', false, 'error', 'That payment was not found.');
  end if;
  if payment.status = 'void' then
    result := jsonb_build_object('ok', true, 'data', jsonb_build_object('paymentId', payment.id));
    return public.pos_remember(p_operation_id, 'voidPayment', result);
  end if;
  if exists (select 1 from public.pos_refunds where payment_id = payment.id) then
    return jsonb_build_object('ok', false, 'error', 'This payment already has a refund, so voiding it would reverse it twice.');
  end if;
  if length(btrim(coalesce(p_payload->>'reason', ''))) = 0 then
    return jsonb_build_object('ok', false, 'error', 'Enter the reason for the void.');
  end if;
  update public.pos_payments set status = 'void' where id = payment.id;
  perform public.pos_audit(payment.branch_id, 'Voided payment', 'Original receipt ' || payment.receipt_no || ' stays on file.');
  result := jsonb_build_object('ok', true, 'data', jsonb_build_object('paymentId', payment.id));
  return public.pos_remember(p_operation_id, 'voidPayment', result);
end;
$$;

create or replace function public.pos_dispatch_transfer(p_operation_id text, p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  replay jsonb;
  account public.pos_accounts;
  stock public.pos_stock;
  qty integer := (p_payload->>'quantity')::integer;
  transfer_id text := 'xfer-' || replace(gen_random_uuid()::text, '-', '');
  result jsonb;
begin
  account := public.pos_require_account();
  replay := public.pos_replay(p_operation_id);
  if replay is not null then
    return replay;
  end if;
  perform public.pos_branch_allowed(p_payload->>'fromBranchId');
  if p_payload->>'fromBranchId' = p_payload->>'toBranchId' then
    return jsonb_build_object('ok', false, 'error', 'Choose two different branches.');
  end if;
  if qty is null or qty <= 0 then
    return jsonb_build_object('ok', false, 'error', 'Enter a quantity to send.');
  end if;
  select * into stock from public.pos_stock
    where branch_id = p_payload->>'fromBranchId' and product_id = p_payload->>'productId'
    for update;
  if stock.id is null or stock.on_hand is null then
    return jsonb_build_object('ok', false, 'error', 'The sending branch has no count for that item.');
  end if;
  if stock.on_hand < qty then
    return jsonb_build_object('ok', false, 'error', 'The sending branch does not have that much on hand.');
  end if;
  update public.pos_stock set on_hand = on_hand - qty where id = stock.id;
  insert into public.pos_transfers (
    id, from_branch_id, to_branch_id, product_id, quantity, status, unit, reason, dispatched_at, dispatched_by
  ) values (
    transfer_id, p_payload->>'fromBranchId', p_payload->>'toBranchId', stock.product_id, qty, 'in_transit',
    stock.unit, btrim(p_payload->>'reason'), now(), account.id
  );
  insert into public.pos_stock_movements (
    id, branch_id, product_id, quantity, unit, reason, at, actor_account_id, kind, source_id
  ) values (
    'mov-' || replace(gen_random_uuid()::text, '-', ''), stock.branch_id, stock.product_id, -qty, stock.unit,
    'Dispatched transfer. ' || btrim(p_payload->>'reason'), now(), account.id, 'transfer_out', transfer_id
  );
  perform public.pos_audit(stock.branch_id, 'Dispatched transfer', qty || ' ' || stock.unit || ' are in transit.');
  result := jsonb_build_object('ok', true, 'data', jsonb_build_object('transferId', transfer_id));
  return public.pos_remember(p_operation_id, 'dispatchTransfer', result);
end;
$$;

create or replace function public.pos_receive_transfer(p_operation_id text, p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  replay jsonb;
  account public.pos_accounts;
  transfer public.pos_transfers;
  stock public.pos_stock;
  result jsonb;
begin
  account := public.pos_require_account();
  replay := public.pos_replay(p_operation_id);
  if replay is not null then
    return replay;
  end if;
  select * into transfer from public.pos_transfers where id = p_payload->>'transferId' for update;
  if transfer.id is null then
    return jsonb_build_object('ok', false, 'error', 'That transfer was not found.');
  end if;
  if transfer.status = 'received' then
    result := jsonb_build_object('ok', true, 'data', jsonb_build_object('transferId', transfer.id));
    return public.pos_remember(p_operation_id, 'receiveTransfer', result);
  end if;
  if transfer.status <> 'in_transit' then
    return jsonb_build_object('ok', false, 'error', 'Only an in-transit transfer can be received.');
  end if;
  if account.role <> 'owner' then
    perform public.pos_branch_allowed(transfer.to_branch_id);
  end if;
  select * into stock from public.pos_stock
    where branch_id = transfer.to_branch_id and product_id = transfer.product_id
    for update;
  if stock.id is null or stock.on_hand is null then
    return jsonb_build_object('ok', false, 'error', 'The receiving count is unavailable. Record a count before receiving.');
  end if;
  update public.pos_stock set on_hand = on_hand + transfer.quantity where id = stock.id;
  update public.pos_transfers set status = 'received', received_at = now(), received_by = account.id where id = transfer.id;
  insert into public.pos_stock_movements (
    id, branch_id, product_id, quantity, unit, reason, at, actor_account_id, kind, source_id
  ) values (
    'mov-' || replace(gen_random_uuid()::text, '-', ''), transfer.to_branch_id, transfer.product_id, transfer.quantity,
    transfer.unit, 'Received transfer', now(), account.id, 'transfer_in', transfer.id
  );
  perform public.pos_audit(transfer.to_branch_id, 'Received transfer', transfer.quantity || ' ' || transfer.unit || ' are now on hand.');
  result := jsonb_build_object('ok', true, 'data', jsonb_build_object('transferId', transfer.id));
  return public.pos_remember(p_operation_id, 'receiveTransfer', result);
end;
$$;

create or replace function public.pos_apply_operation(p_operation_id text, p_name text, p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.pos_require_account();
  if p_operation_id is null or length(btrim(p_operation_id)) = 0 then
    return jsonb_build_object('ok', false, 'error', 'The operation is missing an operation id.');
  end if;
  case p_name
    when 'createBooking' then return public.pos_create_booking(p_operation_id, p_payload);
    when 'rescheduleBooking' then return public.pos_reschedule_booking(p_operation_id, p_payload);
    when 'finishSession' then return public.pos_finish_session(p_operation_id, p_payload);
    when 'takePayment' then return public.pos_take_payment(p_operation_id, p_payload);
    when 'refundPayment' then return public.pos_refund_payment(p_operation_id, p_payload);
    when 'voidPayment' then return public.pos_void_payment(p_operation_id, p_payload);
    when 'dispatchTransfer' then return public.pos_dispatch_transfer(p_operation_id, p_payload);
    when 'receiveTransfer' then return public.pos_receive_transfer(p_operation_id, p_payload);
    else return jsonb_build_object('ok', false, 'error', 'That operation is handled by the server writer.');
  end case;
end;
$$;

revoke all on function public.pos_require_account() from public;
revoke all on function public.pos_apply_operation(text, text, jsonb) from public;
grant execute on function public.pos_apply_operation(text, text, jsonb) to authenticated;
grant execute on function public.pos_replay(text) to authenticated;
