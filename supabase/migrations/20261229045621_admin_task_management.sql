-- DZ Rewards task management: templates for new members, bulk assignment,
-- member submissions, and audited admin approval before any points are credited.

create table if not exists public.dz_tasks (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) between 3 and 120),
  description text not null default '' check (length(description) <= 1000),
  reward_points bigint not null default 0 check (reward_points between 0 and 1000000),
  action_url text,
  is_active boolean not null default true,
  assign_to_new_users boolean not null default false,
  expires_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.dz_task_assignments (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.dz_tasks(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'assigned'
    check (status in ('assigned','submitted','approved','rejected')),
  proof text,
  admin_note text,
  assigned_at timestamptz not null default now(),
  submitted_at timestamptz,
  reviewed_at timestamptz,
  unique(task_id, user_id)
);

create index if not exists dz_task_assignments_user_status_idx
  on public.dz_task_assignments(user_id, status, assigned_at desc);
create index if not exists dz_task_assignments_review_idx
  on public.dz_task_assignments(status, submitted_at desc);
create index if not exists dz_tasks_active_idx on public.dz_tasks(is_active, created_at desc);

alter table public.dz_tasks enable row level security;
alter table public.dz_task_assignments enable row level security;
revoke all on public.dz_tasks from anon, authenticated;
revoke all on public.dz_task_assignments from anon, authenticated;

create or replace function public.dz_is_admin()
returns boolean language sql stable security definer
set search_path = public, auth
as $$
  select auth.uid() is not null and exists (
    select 1 from public.dz_admin_users a where a.user_id = auth.uid()
  );
$$;

create or replace function public.dz_assign_default_tasks(p_user_id uuid)
returns integer language plpgsql security definer
set search_path = public, auth
as $$
declare inserted_count integer;
begin
  if p_user_id is null then return 0; end if;
  insert into public.dz_task_assignments(task_id, user_id)
  select t.id, p_user_id
  from public.dz_tasks t
  where t.is_active = true
    and t.assign_to_new_users = true
    and (t.expires_at is null or t.expires_at > now())
    and not exists (select 1 from public.dz_admin_users da where da.user_id = p_user_id)
  on conflict (task_id, user_id) do nothing;
  get diagnostics inserted_count = row_count;
  return inserted_count;
end;
$$;

create or replace function public.dz_on_auth_user_created_assign_tasks()
returns trigger language plpgsql security definer
set search_path = public, auth
as $$
begin
  perform public.dz_assign_default_tasks(new.id);
  return new;
end;
$$;

drop trigger if exists dz_assign_default_tasks_after_signup on auth.users;
create trigger dz_assign_default_tasks_after_signup
after insert on auth.users
for each row execute function public.dz_on_auth_user_created_assign_tasks();

create or replace function public.admin_list_tasks()
returns table (
  id uuid, title text, description text, reward_points bigint,
  action_url text, is_active boolean, assign_to_new_users boolean,
  expires_at timestamptz, assigned_count bigint, submitted_count bigint,
  approved_count bigint, created_at timestamptz
)
language plpgsql security definer set search_path = public, auth
as $$
begin
  if not public.dz_is_admin() then raise exception 'Admin access required'; end if;
  return query
  select t.id,t.title,t.description,t.reward_points,t.action_url,t.is_active,
    t.assign_to_new_users,t.expires_at,
    count(a.id)::bigint,
    count(a.id) filter (where a.status='submitted')::bigint,
    count(a.id) filter (where a.status='approved')::bigint,
    t.created_at
  from public.dz_tasks t
  left join public.dz_task_assignments a on a.task_id=t.id
  group by t.id order by t.created_at desc;
end;
$$;

create or replace function public.admin_save_task(
  p_task_id uuid,
  p_title text,
  p_description text,
  p_reward_points bigint,
  p_action_url text,
  p_is_active boolean,
  p_assign_to_new_users boolean,
  p_expires_at timestamptz
)
returns uuid language plpgsql security definer set search_path = public, auth
as $$
declare saved_id uuid;
begin
  if not public.dz_is_admin() then raise exception 'Admin access required'; end if;
  if p_title is null or length(trim(p_title)) not between 3 and 120 then raise exception 'Task title must be 3 to 120 characters'; end if;
  if p_reward_points is null or p_reward_points < 0 or p_reward_points > 1000000 then raise exception 'Reward must be between 0 and 1,000,000 points'; end if;
  if p_action_url is not null and length(trim(p_action_url)) > 1000 then raise exception 'Task URL is too long'; end if;
  if p_task_id is null then
    insert into public.dz_tasks(title,description,reward_points,action_url,is_active,assign_to_new_users,expires_at,created_by)
    values(trim(p_title),coalesce(p_description,''),p_reward_points,nullif(trim(coalesce(p_action_url,'')),''),coalesce(p_is_active,true),coalesce(p_assign_to_new_users,false),p_expires_at,auth.uid())
    returning id into saved_id;
  else
    update public.dz_tasks set title=trim(p_title),description=coalesce(p_description,''),
      reward_points=p_reward_points,action_url=nullif(trim(coalesce(p_action_url,'')),''),
      is_active=coalesce(p_is_active,true),assign_to_new_users=coalesce(p_assign_to_new_users,false),
      expires_at=p_expires_at,updated_at=now()
    where id=p_task_id returning id into saved_id;
    if saved_id is null then raise exception 'Task not found'; end if;
  end if;
  return saved_id;
end;
$$;

create or replace function public.admin_assign_task(
  p_task_id uuid,
  p_target text,
  p_user_ids uuid[] default null
)
returns integer language plpgsql security definer set search_path = public, auth
as $$
declare assigned_count integer;
begin
  if not public.dz_is_admin() then raise exception 'Admin access required'; end if;
  if p_target not in ('all','selected') then raise exception 'Invalid assignment target'; end if;
  if not exists(select 1 from public.dz_tasks where id=p_task_id and is_active=true
    and (expires_at is null or expires_at > now())) then raise exception 'Active task not found'; end if;
  if p_target='selected' and coalesce(array_length(p_user_ids,1),0)=0 then raise exception 'Select at least one user'; end if;
  insert into public.dz_task_assignments(task_id,user_id)
  select p_task_id,u.id from auth.users u
  where (p_target='all' or u.id=any(p_user_ids))
    and not exists(select 1 from public.dz_admin_users a where a.user_id=u.id)
  on conflict(task_id,user_id) do nothing;
  get diagnostics assigned_count = row_count;
  return assigned_count;
end;
$$;

create or replace function public.user_list_my_tasks()
returns table (
  assignment_id uuid, task_id uuid, title text, description text,
  reward_points bigint, action_url text, status text, proof text,
  admin_note text, assigned_at timestamptz, submitted_at timestamptz,
  expires_at timestamptz
)
language plpgsql security definer set search_path = public, auth
as $$
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  return query
  select a.id,t.id,t.title,t.description,t.reward_points,t.action_url,
    a.status,a.proof,a.admin_note,a.assigned_at,a.submitted_at,t.expires_at
  from public.dz_task_assignments a join public.dz_tasks t on t.id=a.task_id
  where a.user_id=auth.uid()
    and (t.is_active = true or a.status in ('submitted','approved'))
  order by case a.status when 'assigned' then 0 when 'rejected' then 1 when 'submitted' then 2 else 3 end,
    a.assigned_at desc;
end;
$$;

create or replace function public.user_submit_task(p_assignment_id uuid,p_proof text default null)
returns void language plpgsql security definer set search_path = public, auth
as $$
declare a public.dz_task_assignments%rowtype; t public.dz_tasks%rowtype;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select * into a from public.dz_task_assignments
    where id=p_assignment_id and user_id=auth.uid() for update;
  if not found then raise exception 'Task assignment not found'; end if;
  if a.status not in ('assigned','rejected') then raise exception 'Task cannot be submitted in its current state'; end if;
  select * into t from public.dz_tasks where id=a.task_id;
  if not t.is_active or (t.expires_at is not null and t.expires_at<=now()) then raise exception 'Task is no longer active'; end if;
  if length(coalesce(p_proof,''))>1000 then raise exception 'Proof is too long'; end if;
  update public.dz_task_assignments set status='submitted',
    proof=nullif(trim(coalesce(p_proof,'')),''),admin_note=null,submitted_at=now(),reviewed_at=null
  where id=p_assignment_id;
end;
$$;

create or replace function public.admin_list_task_submissions()
returns table (
  assignment_id uuid, task_id uuid, user_id uuid, title text,
  reward_points bigint, proof text, status text, assigned_at timestamptz,
  submitted_at timestamptz, username text, full_name text, email text
)
language plpgsql security definer set search_path = public, auth
as $$
begin
  if not public.dz_is_admin() then raise exception 'Admin access required'; end if;
  return query
  select a.id,t.id,a.user_id,t.title,t.reward_points,a.proof,a.status,
    a.assigned_at,a.submitted_at,p.username,p.full_name,u.email::text
  from public.dz_task_assignments a
  join public.dz_tasks t on t.id=a.task_id
  join auth.users u on u.id=a.user_id
  left join public.profiles p on p.id=a.user_id
  where a.status='submitted'
  order by a.submitted_at asc;
end;
$$;

create or replace function public.admin_review_task_submission(
  p_assignment_id uuid,p_decision text,p_admin_note text default null
)
returns void language plpgsql security definer set search_path = public, auth
as $$
declare a public.dz_task_assignments%rowtype; t public.dz_tasks%rowtype;
begin
  if not public.dz_is_admin() then raise exception 'Admin access required'; end if;
  if p_decision not in ('approved','rejected') then raise exception 'Invalid review decision'; end if;
  select * into a from public.dz_task_assignments where id=p_assignment_id for update;
  if not found or a.status<>'submitted' then raise exception 'Submission is no longer pending review'; end if;
  select * into t from public.dz_tasks where id=a.task_id;
  if p_decision='approved' and t.reward_points>0 then
    perform 1 from public.wallets where user_id=a.user_id for update;
    if not found then raise exception 'Wallet not found for this user'; end if;
    insert into public.wallet_transactions(user_id,transaction_type,amount,description,reference_id)
    values(a.user_id,'credit',t.reward_points,'Task reward: '||t.title,'task-reward:'||a.id::text)
    on conflict(reference_id) do nothing;
    if found then
      update public.wallets set points=points+t.reward_points,updated_at=now()
      where user_id=a.user_id;
    end if;
  end if;
  update public.dz_task_assignments set status=p_decision,
    admin_note=nullif(trim(coalesce(p_admin_note,'')),''),reviewed_at=now()
  where id=p_assignment_id;
end;
$$;

create or replace function public.admin_delete_task(p_task_id uuid)
returns void language plpgsql security definer set search_path = public, auth
as $$
begin
  if not public.dz_is_admin() then raise exception 'Admin access required'; end if;
  -- Archive rather than hard-delete: preserve assignments and reward audit history.
  update public.dz_tasks set is_active=false, assign_to_new_users=false, updated_at=now()
  where id=p_task_id;
  if not found then raise exception 'Task not found'; end if;
end;
$$;

revoke all on function public.dz_is_admin() from public, anon, authenticated;
revoke all on function public.dz_assign_default_tasks(uuid) from public, anon, authenticated;
revoke all on function public.dz_on_auth_user_created_assign_tasks() from public, anon, authenticated;
revoke all on function public.admin_list_tasks() from public, anon, authenticated;
revoke all on function public.admin_save_task(uuid,text,text,bigint,text,boolean,boolean,timestamptz) from public, anon, authenticated;
revoke all on function public.admin_assign_task(uuid,text,uuid[]) from public, anon, authenticated;
revoke all on function public.user_list_my_tasks() from public, anon;
revoke all on function public.user_submit_task(uuid,text) from public, anon;
revoke all on function public.admin_list_task_submissions() from public, anon, authenticated;
revoke all on function public.admin_review_task_submission(uuid,text,text) from public, anon, authenticated;
revoke all on function public.admin_delete_task(uuid) from public, anon, authenticated;

grant execute on function public.admin_list_tasks() to authenticated;
grant execute on function public.admin_save_task(uuid,text,text,bigint,text,boolean,boolean,timestamptz) to authenticated;
grant execute on function public.admin_assign_task(uuid,text,uuid[]) to authenticated;
grant execute on function public.user_list_my_tasks() to authenticated;
grant execute on function public.user_submit_task(uuid,text) to authenticated;
grant execute on function public.admin_list_task_submissions() to authenticated;
grant execute on function public.admin_review_task_submission(uuid,text,text) to authenticated;
grant execute on function public.admin_delete_task(uuid) to authenticated;
