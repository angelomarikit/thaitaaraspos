-- Staff accounts run branch POS (walk-in, checkout, stock, etc.).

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
  if account.role <> 'owner' and account.branch_id is distinct from p_branch_id then
    raise exception 'That branch is outside this account.';
  end if;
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
  perform public.pos_branch_allowed(session.branch_id);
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