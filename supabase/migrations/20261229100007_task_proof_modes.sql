-- Let task owners choose whether members submit text or an image as proof.
alter table public.dz_tasks
  add column if not exists proof_type text not null default 'text'
  check (proof_type in ('text','image'));

alter table public.dz_task_assignments
  add column if not exists proof_image_path text;

-- Private storage: members can upload only into their own user-id folder.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('dz-task-proofs','dz-task-proofs',false,5242880,array['image/jpeg','image/png','image/webp'])
on conflict (id) do update
set public=false,file_size_limit=5242880,allowed_mime_types=array['image/jpeg','image/png','image/webp'];

drop policy if exists "Members upload own task proof images" on storage.objects;
create policy "Members upload own task proof images"
on storage.objects for insert to authenticated
with check (bucket_id='dz-task-proofs' and (storage.foldername(name))[1]=auth.uid()::text);

drop policy if exists "Platform owner reads task proof images" on storage.objects;
create policy "Platform owner reads task proof images"
on storage.objects for select to authenticated
using (bucket_id='dz-task-proofs' and auth.uid()='759cc57e-4808-4513-9bbe-7d3772cd03a3'::uuid);

drop policy if exists "Members update own task proof images" on storage.objects;
create policy "Members update own task proof images"
on storage.objects for update to authenticated
using (bucket_id='dz-task-proofs' and (storage.foldername(name))[1]=auth.uid()::text)
with check (bucket_id='dz-task-proofs' and (storage.foldername(name))[1]=auth.uid()::text);

drop function if exists public.admin_list_tasks();
create function public.admin_list_tasks()
returns table (
  id uuid, title text, description text, reward_points bigint,
  action_url text, is_active boolean, assign_to_new_users boolean,
  expires_at timestamptz, assigned_count bigint, submitted_count bigint,
  approved_count bigint, created_at timestamptz, proof_type text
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
    t.created_at,t.proof_type
  from public.dz_tasks t
  left join public.dz_task_assignments a on a.task_id=t.id
  group by t.id order by t.created_at desc;
end;
$$;

create or replace function public.admin_save_task(
  p_task_id uuid,p_title text,p_description text,p_reward_points bigint,
  p_action_url text,p_is_active boolean,p_assign_to_new_users boolean,
  p_expires_at timestamptz,p_proof_type text default 'text'
)
returns uuid language plpgsql security definer set search_path = public, auth
as $$
declare saved_id uuid;
begin
  if not public.dz_is_admin() then raise exception 'Admin access required'; end if;
  if p_title is null or length(trim(p_title)) not between 3 and 120 then raise exception 'Task title must be 3 to 120 characters'; end if;
  if p_reward_points is null or p_reward_points < 0 or p_reward_points > 1000000 then raise exception 'Reward must be between 0 and 1,000,000 points'; end if;
  if p_action_url is not null and length(trim(p_action_url)) > 1000 then raise exception 'Task URL is too long'; end if;
  if coalesce(p_proof_type,'text') not in ('text','image') then raise exception 'Invalid proof type'; end if;
  if p_task_id is null then
    insert into public.dz_tasks(title,description,reward_points,action_url,is_active,assign_to_new_users,expires_at,created_by,proof_type)
    values(trim(p_title),coalesce(p_description,''),p_reward_points,nullif(trim(coalesce(p_action_url,'')),''),coalesce(p_is_active,true),coalesce(p_assign_to_new_users,false),p_expires_at,auth.uid(),coalesce(p_proof_type,'text'))
    returning id into saved_id;
  else
    update public.dz_tasks set title=trim(p_title),description=coalesce(p_description,''),
      reward_points=p_reward_points,action_url=nullif(trim(coalesce(p_action_url,'')),''),
      is_active=coalesce(p_is_active,true),assign_to_new_users=coalesce(p_assign_to_new_users,false),
      expires_at=p_expires_at,proof_type=coalesce(p_proof_type,'text'),updated_at=now()
    where id=p_task_id returning id into saved_id;
    if saved_id is null then raise exception 'Task not found'; end if;
  end if;
  return saved_id;
end;
$$;

drop function if exists public.user_list_my_tasks();
create function public.user_list_my_tasks()
returns table (
  assignment_id uuid, task_id uuid, title text, description text,
  reward_points bigint, action_url text, status text, proof text,
  admin_note text, assigned_at timestamptz, submitted_at timestamptz,
  expires_at timestamptz, proof_type text, proof_image_path text
)
language plpgsql security definer set search_path = public, auth
as $$
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  return query
  select a.id,t.id,t.title,t.description,t.reward_points,t.action_url,
    a.status,a.proof,a.admin_note,a.assigned_at,a.submitted_at,t.expires_at,
    t.proof_type,a.proof_image_path
  from public.dz_task_assignments a join public.dz_tasks t on t.id=a.task_id
  where a.user_id=auth.uid()
    and (t.is_active = true or a.status in ('submitted','approved'))
  order by case a.status when 'assigned' then 0 when 'rejected' then 1 when 'submitted' then 2 else 3 end,
    a.assigned_at desc;
end;
$$;

create or replace function public.user_submit_task(
  p_assignment_id uuid,p_proof text default null,p_proof_image_path text default null
)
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
  if t.proof_type='text' and (length(trim(coalesce(p_proof,'')))=0 or length(p_proof)>1000) then
    raise exception 'Text proof is required and must be at most 1000 characters';
  end if;
  if t.proof_type='image' and (
    p_proof_image_path is null
    or split_part(p_proof_image_path,'/',1)<>auth.uid()::text
    or length(p_proof_image_path)>500
  ) then raise exception 'A valid proof image is required'; end if;
  update public.dz_task_assignments set status='submitted',
    proof=case when t.proof_type='text' then nullif(trim(coalesce(p_proof,'')),'') else null end,
    proof_image_path=case when t.proof_type='image' then p_proof_image_path else null end,
    admin_note=null,submitted_at=now(),reviewed_at=null
  where id=p_assignment_id;
end;
$$;

drop function if exists public.admin_list_task_submissions();
create function public.admin_list_task_submissions()
returns table (
  assignment_id uuid, task_id uuid, user_id uuid, title text,
  reward_points bigint, proof text, status text, assigned_at timestamptz,
  submitted_at timestamptz, username text, full_name text, email text,
  proof_type text, proof_image_path text
)
language plpgsql security definer set search_path = public, auth
as $$
begin
  if not public.dz_is_admin() then raise exception 'Admin access required'; end if;
  return query
  select a.id,t.id,a.user_id,t.title,t.reward_points,a.proof,a.status,
    a.assigned_at,a.submitted_at,p.username,p.full_name,u.email::text,
    t.proof_type,a.proof_image_path
  from public.dz_task_assignments a
  join public.dz_tasks t on t.id=a.task_id
  join auth.users u on u.id=a.user_id
  left join public.profiles p on p.id=a.user_id
  where a.status='submitted'
  order by a.submitted_at asc;
end;
$$;

revoke all on function public.admin_save_task(uuid,text,text,bigint,text,boolean,boolean,timestamptz) from public,anon,authenticated;
revoke all on function public.admin_save_task(uuid,text,text,bigint,text,boolean,boolean,timestamptz,text) from public,anon,authenticated;
grant execute on function public.admin_save_task(uuid,text,text,bigint,text,boolean,boolean,timestamptz,text) to authenticated;
revoke all on function public.user_submit_task(uuid,text) from public,anon,authenticated;
revoke all on function public.user_submit_task(uuid,text,text) from public,anon,authenticated;
grant execute on function public.user_submit_task(uuid,text,text) to authenticated;
