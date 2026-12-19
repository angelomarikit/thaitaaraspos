-- Run once in Supabase SQL Editor if branch logins were created as therapist staff.
-- 1) Run supabase/scripts/patch-service-role-functions.sql if service-role account updates fail.
-- 2) Run this file. Receptionists get full branch POS; role staff stays therapist / My Day.

update public.pos_accounts
set
  role = 'receptionist',
  therapist_id = null,
  display_name = 'Los Baños Reception',
  branch_id = 'branch-los-banos',
  active = true
where id = 'acct-staff-lb';

update public.pos_accounts
set
  role = 'receptionist',
  therapist_id = null,
  display_name = 'Masapang Victoria Reception',
  branch_id = 'branch-masapang',
  active = true
where id = 'acct-staff-mv';

update public.pos_accounts
set
  role = 'receptionist',
  therapist_id = null,
  display_name = 'Bay Reception',
  branch_id = 'branch-bay',
  active = true
where id = 'acct-staff-bay';

update public.pos_therapists
set account_id = null
where id in ('th-live-lb-staff', 'th-live-mv-staff', 'th-live-bay-staff');