-- DZ Rewards: public community chat and profile avatars
alter table public.profiles
  add column if not exists avatar_url text;

create table if not exists public.community_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  message text not null check (char_length(btrim(message)) between 1 and 1000),
  author_name text not null,
  author_avatar_url text,
  created_at timestamptz not null default now()
);

create index if not exists community_messages_created_at_idx
  on public.community_messages (created_at desc);

alter table public.community_messages enable row level security;

drop policy if exists "Authenticated users can read community messages" on public.community_messages;
create policy "Authenticated users can read community messages"
  on public.community_messages for select
  to authenticated
  using (true);

drop policy if exists "Users can send their own community messages" on public.community_messages;
create policy "Users can send their own community messages"
  on public.community_messages for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete their own community messages" on public.community_messages;
create policy "Users can delete their own community messages"
  on public.community_messages for delete
  to authenticated
  using (auth.uid() = user_id);

create or replace function public.set_community_message_author()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  profile_row public.profiles%rowtype;
begin
  if auth.uid() is null or auth.uid() <> new.user_id then
    raise exception 'Not allowed to send as another user';
  end if;

  select * into profile_row
  from public.profiles
  where id = new.user_id;

  new.author_name := coalesce(nullif(btrim(profile_row.username), ''), nullif(btrim(profile_row.full_name), ''), 'DZ Member');
  new.author_avatar_url := profile_row.avatar_url;
  new.message := btrim(new.message);
  return new;
end;
$$;

drop trigger if exists set_community_message_author_trigger on public.community_messages;
create trigger set_community_message_author_trigger
  before insert on public.community_messages
  for each row execute function public.set_community_message_author();

-- Public avatar bucket; each member may upload only inside their own UUID folder.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('dz-avatars', 'dz-avatars', true, 3145728, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update
set public = true,
    file_size_limit = 3145728,
    allowed_mime_types = array['image/jpeg','image/png','image/webp'];

drop policy if exists "Public can view DZ avatars" on storage.objects;
create policy "Public can view DZ avatars"
  on storage.objects for select
  using (bucket_id = 'dz-avatars');

drop policy if exists "Users upload own DZ avatar" on storage.objects;
create policy "Users upload own DZ avatar"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'dz-avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "Users update own DZ avatar" on storage.objects;
create policy "Users update own DZ avatar"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'dz-avatars' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'dz-avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "Users delete own DZ avatar" on storage.objects;
create policy "Users delete own DZ avatar"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'dz-avatars' and (storage.foldername(name))[1] = auth.uid()::text);
