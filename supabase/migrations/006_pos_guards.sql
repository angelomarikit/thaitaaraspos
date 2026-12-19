-- Prevent application users from promoting themselves or reassigning a branch.
-- Ledger edits stay blocked by revoked grants and missing write policies.
-- Security definer functions still see auth.uid(), so a ledger trigger would
-- also block the authorized refund and void functions.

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

drop trigger if exists pos_accounts_guard on public.pos_accounts;
create trigger pos_accounts_guard
before update on public.pos_accounts
for each row execute function public.pos_forbid_account_escalation();
