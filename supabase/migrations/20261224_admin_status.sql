-- Expose a minimal admin-status check for the signed-in user.
-- The admin table itself remains inaccessible to authenticated clients.

create or replace function public.is_current_user_admin()
returns boolean
language sql
stable
security definer
set search_path = public, auth
as $$
  select auth.uid() is not null
    and exists (
      select 1
      from public.dz_admin_users a
      where a.user_id = auth.uid()
    );
$$;

revoke all on function public.is_current_user_admin() from public;
grant execute on function public.is_current_user_admin() to authenticated;
