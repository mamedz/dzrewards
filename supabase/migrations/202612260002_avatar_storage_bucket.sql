-- Create the public avatar bucket and user-scoped object access.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('dz-avatars', 'dz-avatars', true, 3145728, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Users can read own avatar" on storage.objects;
create policy "Users can read own avatar"
on storage.objects for select to authenticated
using (bucket_id = 'dz-avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "Public can view avatars" on storage.objects;
create policy "Public can view avatars"
on storage.objects for select to public
using (bucket_id = 'dz-avatars');
