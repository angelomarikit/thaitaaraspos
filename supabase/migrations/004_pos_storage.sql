-- Private therapist photos. Website storage buckets and cms policies are not changed.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'pos-therapist-photos',
  'pos-therapist-photos',
  false,
  250000,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set public = false,
    file_size_limit = 250000,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

drop policy if exists pos_photos_read on storage.objects;
create policy pos_photos_read on storage.objects
for select to authenticated
using (
  bucket_id = 'pos-therapist-photos'
  and public.pos_account_id() is not null
  and (
    public.pos_account_role() = 'owner'
    or split_part(name, '/', 1) = public.pos_account_branch()
  )
  and (
    public.pos_account_role() <> 'staff'
    or split_part(name, '/', 2) = public.pos_account_therapist()
  )
);

drop policy if exists pos_photos_write on storage.objects;
create policy pos_photos_write on storage.objects
for insert to authenticated
with check (
  bucket_id = 'pos-therapist-photos'
  and public.pos_account_role() in ('owner', 'receptionist')
  and (
    public.pos_account_role() = 'owner'
    or split_part(name, '/', 1) = public.pos_account_branch()
  )
);

drop policy if exists pos_photos_update on storage.objects;
create policy pos_photos_update on storage.objects
for update to authenticated
using (
  bucket_id = 'pos-therapist-photos'
  and public.pos_account_role() in ('owner', 'receptionist')
  and (
    public.pos_account_role() = 'owner'
    or split_part(name, '/', 1) = public.pos_account_branch()
  )
);

drop policy if exists pos_photos_delete on storage.objects;
create policy pos_photos_delete on storage.objects
for delete to authenticated
using (
  bucket_id = 'pos-therapist-photos'
  and public.pos_account_role() in ('owner', 'receptionist')
  and (
    public.pos_account_role() = 'owner'
    or split_part(name, '/', 1) = public.pos_account_branch()
  )
);
