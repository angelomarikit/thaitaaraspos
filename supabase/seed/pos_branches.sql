-- Production branch seed. No accounts, passwords, sample sales, or test fixtures.
-- Safe to re-run. Does not touch cms_* rows.

insert into public.pos_branches (id, code, website_branch_id, name, address, pos_enabled, stock_snapshot)
values
  ('branch-los-banos', 'LB', 'branch-los-banos', 'Los Baños, Laguna', 'Los Baños, Laguna', true, 'unavailable'),
  ('branch-masapang', 'MV', 'branch-masapang', 'Masapang, Victoria, Laguna', 'Masapang, Victoria, Laguna', true, 'unavailable'),
  ('branch-bay', 'BAY', 'branch-bay', 'Bay, Laguna', '2nd Floor, JED Building, National Highway, Sto. Domingo, Bay, Laguna — in front of Lola''s Cafe', true, 'unavailable')
on conflict (id) do update
set code = excluded.code,
    website_branch_id = excluded.website_branch_id,
    name = excluded.name,
    address = excluded.address,
    pos_enabled = true;
