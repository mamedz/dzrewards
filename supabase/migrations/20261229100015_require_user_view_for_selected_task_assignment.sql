-- Selected task assignment reveals/targets specific accounts and therefore requires view_users.
-- Bulk assignment to all users remains available to manage_tasks staff.
-- This migration is committed to the PR branch only; it is not applied to production.

create or replace function public.admin_assign_task(
  p_task_id uuid,
  p_target text,
  p_user_ids uuid[] default null
)
returns integer
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  assigned_count integer;
begin
  perform public.dz_require_admin_permission('manage_tasks');

  if p_target not in ('all','selected') then
    raise exception 'Invalid assignment target';
  end if;

  if p_target='selected' then
    perform public.dz_require_admin_permission('view_users');
    if coalesce(array_length(p_user_ids,1),0)=0 then
      raise exception 'Select at least one user';
    end if;
  end if;

  if not exists(
    select 1 from public.dz_tasks
    where id=p_task_id and is_active=true
      and (expires_at is null or expires_at>now())
  ) then
    raise exception 'Active task not found';
  end if;

  insert into public.dz_task_assignments(task_id,user_id)
  select p_task_id,u.id
  from auth.users u
  where (p_target='all' or u.id=any(p_user_ids))
    and not exists(select 1 from public.dz_admin_users a where a.user_id=u.id)
  on conflict(task_id,user_id) do nothing;

  get diagnostics assigned_count=row_count;
  return assigned_count;
end;
$$;

revoke all on function public.admin_assign_task(uuid,text,uuid[]) from public, anon;
grant execute on function public.admin_assign_task(uuid,text,uuid[]) to authenticated;
