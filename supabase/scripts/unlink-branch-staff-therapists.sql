-- Branch staff run the full POS. Clear therapist login links from the first provision pass.
-- Safe to run more than once.

update public.pos_accounts
set therapist_id = null
where id in ('acct-staff-lb', 'acct-staff-mv', 'acct-staff-bay');

update public.pos_therapists
set account_id = null
where id in ('th-live-lb-staff', 'th-live-mv-staff', 'th-live-bay-staff');