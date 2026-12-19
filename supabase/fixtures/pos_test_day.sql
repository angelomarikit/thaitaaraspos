-- Test fixtures only. Do not run on the production website project.
-- Requires pos_branches and a private owner bootstrap first.
-- Sample catalog and a clean Los Baños oil count for the acceptance scenario.

insert into public.pos_products (id, name, unit, price_centavos, kind, active)
values
  ('sample-oil', 'Sample massage oil', 'mL', null, 'consumable', true),
  ('sample-towel', 'Sample towel', 'piece', 15000, 'retail', true)
on conflict (id) do nothing;

insert into public.pos_services (
  id, name, category, duration_minutes, duration_label, price_centavos, source, sample, active, kind, cleaning_buffer_minutes
) values (
  'sample-massage-60', 'Sample 60-minute massage', 'Sample (not on the website menu)', 60, '60 Minutes', 50000, 'sample', true, true, 'service', 10
)
on conflict (id) do nothing;

insert into public.pos_service_branches (service_id, branch_id)
values
  ('sample-massage-60', 'branch-los-banos'),
  ('sample-massage-60', 'branch-masapang'),
  ('sample-massage-60', 'branch-bay')
on conflict do nothing;

insert into public.pos_recipes (service_id, product_id, quantity)
values ('sample-massage-60', 'sample-oil', 20)
on conflict do nothing;

insert into public.pos_stock (id, branch_id, product_id, on_hand, unit, threshold)
values
  ('stk-lb-oil', 'branch-los-banos', 'sample-oil', 1000, 'mL', 200),
  ('stk-mv-oil', 'branch-masapang', 'sample-oil', 0, 'mL', 200),
  ('stk-bay-oil', 'branch-bay', 'sample-oil', null, 'mL', 200)
on conflict (id) do nothing;

insert into public.pos_rooms (id, branch_id, name, kind, status)
values
  ('room-lb-1', 'branch-los-banos', 'Room 1', 'room', 'ready'),
  ('room-mv-1', 'branch-masapang', 'Room 1', 'room', 'ready'),
  ('room-bay-1', 'branch-bay', 'Room 1', 'room', 'ready')
on conflict (id) do nothing;
