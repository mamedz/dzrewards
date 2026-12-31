-- Support chat image attachments. Keep the bucket private and scope access to conversation participants.
alter table public.admin_messages
  add column if not exists attachment_path text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'support-attachments',
  'support-attachments',
  false,
  4194304,
  array['image/jpeg','image/png','image/webp']
)
on conflict (id) do update
set public = false,
    file_size_limit = 4194304,
    allowed_mime_types = array['image/jpeg','image/png','image/webp'];

drop policy if exists "Support participants upload conversation images" on storage.objects;
create policy "Support participants upload conversation images"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'support-attachments'
  and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or public.dz_has_admin_permission('manage_messages')
  )
);

drop policy if exists "Support participants read conversation images" on storage.objects;
create policy "Support participants read conversation images"
on storage.objects for select to authenticated
using (
  bucket_id = 'support-attachments'
  and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or public.dz_has_admin_permission('manage_messages')
  )
);
