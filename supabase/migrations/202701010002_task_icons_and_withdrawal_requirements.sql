-- Per-task icons, member task display, and withdrawal requirement list.
alter table public.dz_tasks add column if not exists icon text not null default '🎯';
alter table public.dz_tasks drop constraint if exists dz_tasks_icon_length_check;
alter table public.dz_tasks add constraint dz_tasks_icon_length_check check (char_length(icon) between 1 and 16);

drop function if exists public.admin_list_tasks();
create function public.admin_list_tasks()
returns table(id uuid,title text,description text,reward_points bigint,action_url text,is_active boolean,
 assign_to_new_users boolean,expires_at timestamptz,assigned_count bigint,submitted_count bigint,
 approved_count bigint,created_at timestamptz,proof_type text,required_for_withdrawal boolean,icon text)
language plpgsql security definer set search_path=public,auth
as $$
begin
 perform public.dz_require_admin_permission('manage_tasks');
 return query select t.id,t.title,t.description,t.reward_points,t.action_url,t.is_active,t.assign_to_new_users,
  t.expires_at,count(a.id)::bigint,count(a.id) filter(where a.status='submitted')::bigint,
  count(a.id) filter(where a.status='approved')::bigint,t.created_at,t.proof_type,t.required_for_withdrawal,t.icon
 from public.dz_tasks t left join public.dz_task_assignments a on a.task_id=t.id
 group by t.id order by t.created_at desc;
end;
$$;
grant execute on function public.admin_list_tasks() to authenticated;

drop function if exists public.admin_save_task(uuid,text,text,bigint,text,boolean,boolean,timestamptz,text,boolean);
create function public.admin_save_task(
 p_task_id uuid,p_title text,p_description text,p_reward_points bigint,p_action_url text,
 p_is_active boolean,p_assign_to_new_users boolean,p_expires_at timestamptz,
 p_proof_type text default 'text',p_required_for_withdrawal boolean default false,p_icon text default '🎯')
returns uuid language plpgsql security definer set search_path=public,auth
as $$
declare saved_id uuid; chosen_icon text:=coalesce(nullif(trim(p_icon),''),'🎯');
begin
 perform public.dz_require_admin_permission('manage_tasks');
 if p_title is null or length(trim(p_title)) not between 3 and 120 then raise exception 'Task title must be 3 to 120 characters'; end if;
 if p_reward_points is null or p_reward_points<0 or p_reward_points>1000000 then raise exception 'Reward must be between 0 and 1000000 points'; end if;
 if p_action_url is not null and length(trim(p_action_url))>1000 then raise exception 'Task URL is too long'; end if;
 if coalesce(p_proof_type,'text') not in ('text','image') then raise exception 'Invalid proof type'; end if;
 if char_length(chosen_icon)>16 then raise exception 'Task icon is too long'; end if;
 if p_task_id is null then
  insert into public.dz_tasks(title,description,reward_points,action_url,is_active,assign_to_new_users,expires_at,created_by,proof_type,required_for_withdrawal,icon)
  values(trim(p_title),coalesce(p_description,''),p_reward_points,nullif(trim(coalesce(p_action_url,'')),''),coalesce(p_is_active,true),coalesce(p_assign_to_new_users,false),p_expires_at,auth.uid(),coalesce(p_proof_type,'text'),
   case when auth.uid()='759cc57e-4808-4513-9bbe-7d3772cd03a3'::uuid then coalesce(p_required_for_withdrawal,false) else false end,chosen_icon)
  returning id into saved_id;
 else
  update public.dz_tasks set title=trim(p_title),description=coalesce(p_description,''),reward_points=p_reward_points,
   action_url=nullif(trim(coalesce(p_action_url,'')),''),is_active=coalesce(p_is_active,true),
   assign_to_new_users=coalesce(p_assign_to_new_users,false),expires_at=p_expires_at,proof_type=coalesce(p_proof_type,'text'),
   required_for_withdrawal=case when auth.uid()='759cc57e-4808-4513-9bbe-7d3772cd03a3'::uuid then coalesce(p_required_for_withdrawal,false) else required_for_withdrawal end,
   icon=chosen_icon,updated_at=now()
  where id=p_task_id returning id into saved_id;
  if saved_id is null then raise exception 'Task not found'; end if;
 end if;
 return saved_id;
end;
$$;
revoke all on function public.admin_save_task(uuid,text,text,bigint,text,boolean,boolean,timestamptz,text,boolean,text) from public,anon;
grant execute on function public.admin_save_task(uuid,text,text,bigint,text,boolean,boolean,timestamptz,text,boolean,text) to authenticated;

drop function if exists public.user_list_my_tasks();
create function public.user_list_my_tasks()
returns table(assignment_id uuid,task_id uuid,title text,description text,reward_points bigint,action_url text,
 status text,proof text,admin_note text,assigned_at timestamptz,submitted_at timestamptz,expires_at timestamptz,
 proof_type text,proof_image_path text,icon text)
language plpgsql security definer set search_path=public,auth
as $$
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 return query select a.id,t.id,t.title,t.description,t.reward_points,t.action_url,a.status,a.proof,a.admin_note,
  a.assigned_at,a.submitted_at,t.expires_at,t.proof_type,a.proof_image_path,t.icon
 from public.dz_task_assignments a join public.dz_tasks t on t.id=a.task_id
 where a.user_id=auth.uid() and (t.is_active=true or a.status in ('submitted','approved'))
 order by case a.status when 'assigned' then 0 when 'rejected' then 1 when 'submitted' then 2 else 3 end,a.assigned_at desc;
end;
$$;
grant execute on function public.user_list_my_tasks() to authenticated;

drop function if exists public.user_list_my_withdrawal_tasks();
create function public.user_list_my_withdrawal_tasks()
returns table(task_id uuid,title text,icon text,status text)
language sql stable security definer set search_path=public,auth
as $$
 select t.id,t.title,t.icon,a.status from public.dz_task_assignments a
 join public.dz_tasks t on t.id=a.task_id
 where a.user_id=auth.uid() and t.required_for_withdrawal=true and t.is_active=true
  and (t.expires_at is null or t.expires_at>now())
 order by t.created_at desc;
$$;
revoke all on function public.user_list_my_withdrawal_tasks() from public,anon;
grant execute on function public.user_list_my_withdrawal_tasks() to authenticated;
