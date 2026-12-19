-- Run once in Supabase SQL Editor if account maintenance reports
-- "permission denied for function pos_account_role".

create or replace function public.pos_forbid_account_escalation()
returns trigger
language plpgsql
as $$
begin
  if auth.uid() is null then
    return new;
  end if;
  if public.pos_account_role() = 'owner' then
    return new;
  end if;
  if tg_op = 'UPDATE' then
    if new.role is distinct from old.role or new.branch_id is distinct from old.branch_id or new.username is distinct from old.username then
      raise exception 'Role, branch, and username cannot be changed from the client.';
    end if;
  end if;
  return new;
end;
$$;

grant execute on function public.pos_account_id() to service_role;
grant execute on function public.pos_account_role() to service_role;
grant execute on function public.pos_account_branch() to service_role;
grant execute on function public.pos_account_therapist() to service_role;
grant execute on function public.pos_can_see_branch(text) to service_role;