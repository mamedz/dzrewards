-- Restore the profile Data API permissions required by the profile page.
-- RLS keeps every operation scoped to the authenticated user's own row.
grant select, insert, update on table public.profiles to authenticated;

drop policy if exists "update own profile" on public.profiles;
create policy "update own profile"
on public.profiles
for update
to authenticated
using ((select auth.uid()) = id)
with check ((select auth.uid()) = id);

drop policy if exists "insert own profile" on public.profiles;
create policy "insert own profile"
on public.profiles
for insert
to authenticated
with check ((select auth.uid()) = id);
