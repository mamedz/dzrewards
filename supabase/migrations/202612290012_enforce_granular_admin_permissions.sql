-- Enforce granular administrator permissions inside privileged database operations.
-- The platform owner is always allowed; delegated admins receive only explicit keys.
-- Financial payouts and manual credits remain owner-only until a separate approval workflow exists.

-- User directory and account controls.
create or replace function public.admin_list_users()
returns table (
  user_id uuid, email text, registered_at timestamptz, full_name text,
  username text, phone text, balance_points numeric
)
language plpgsql security definer set search_path=public,auth
as $$
begin
  perform public.dz_require_admin_permission('view_users');
  return query
  select u.id,u.email::text,u.created_at,p.full_name::text,p.username::text,p.phone::text,
    coalesce(sum(case when wt.transaction_type='credit' then wt.amount
      when wt.transaction_type='debit' then -wt.amount else 0 end),0)::numeric(20,4)
  from auth.users u
  left join public.profiles p on p.id=u.id
  left join public.wallet_transactions wt on wt.user_id=u.id
  group by u.id,u.email,u.created_at,p.full_name,p.username,p.phone
  order by u.created_at desc;
end;
$$;

create or replace function public.admin_list_bans()
returns table(user_id uuid,email text,reason text,banned_by uuid,created_at timestamptz,expires_at timestamptz)
language plpgsql security definer set search_path=public,auth
as $$
begin
  perform public.dz_require_admin_permission('view_users');
  return query select b.user_id,u.email::text,b.reason,b.banned_by,b.created_at,b.expires_at
  from public.dz_user_bans b join auth.users u on u.id=b.user_id
  where b.expires_at is null or b.expires_at>now() order by b.created_at desc;
end;
$$;

create or replace function public.admin_set_user_ban(
  input_user_id uuid,input_ban boolean,input_reason text default null
)
returns void language plpgsql security definer set search_path=public,auth
as $$
begin
  perform public.dz_require_admin_permission('ban_users');
  if input_user_id is null or not exists(select 1 from auth.users where id=input_user_id) then
    raise exception 'User not found';
  end if;
  if input_user_id='759cc57e-4808-4513-9bbe-7d3772cd03a3'::uuid then
    raise exception 'The project owner cannot be banned';
  end if;
  if input_ban then
    if input_reason is null or length(trim(input_reason))<3 or length(trim(input_reason))>500 then
      raise exception 'A valid ban reason is required';
    end if;
    insert into public.dz_user_bans(user_id,reason,banned_by)
    values(input_user_id,trim(input_reason),auth.uid())
    on conflict(user_id) do update set reason=excluded.reason,banned_by=excluded.banned_by,
      created_at=now(),expires_at=null;
  else
    delete from public.dz_user_bans where user_id=input_user_id;
  end if;
end;
$$;

-- Wallet credit adjustments are restricted to the owner; a delegated credit role
-- must not become a route around payout and ledger controls.
create or replace function public.admin_add_user_credit(
  input_user_id uuid,input_amount bigint,input_reason text
)
returns void language plpgsql security definer set search_path=public,auth
as $$
begin
  if auth.uid() is distinct from '759cc57e-4808-4513-9bbe-7d3772cd03a3'::uuid then
    raise exception 'Owner approval required for manual wallet credits' using errcode='42501';
  end if;
  if input_user_id is null or not exists(select 1 from auth.users where id=input_user_id) then
    raise exception 'User not found';
  end if;
  if input_amount is null or input_amount<1 or input_amount>1000000 then
    raise exception 'Credit amount must be between 1 and 1000000 points';
  end if;
  if input_reason is null or length(trim(input_reason))<3 or length(trim(input_reason))>200 then
    raise exception 'A reason between 3 and 200 characters is required';
  end if;
  perform 1 from public.wallets where user_id=input_user_id for update;
  if not found then raise exception 'Wallet not found for this user'; end if;
  insert into public.wallet_transactions(user_id,transaction_type,amount,description)
  values(input_user_id,'credit',input_amount,
    'ADMIN CREDIT by '||auth.uid()::text||': '||trim(input_reason));
end;
$$;

-- Withdrawal data can be inspected by explicitly delegated staff. Approvals,
-- rejection and marking paid remain owner-only because they move financial value.
create or replace function public.admin_list_withdrawal_requests()
returns table (
 id uuid,user_id uuid,amount_points bigint,payout_method text,payout_details text,
 status text,admin_note text,created_at timestamptz,reviewed_at timestamptz
)
language plpgsql security definer set search_path=public,auth
as $$
begin
  perform public.dz_require_admin_permission('view_withdrawals');
  return query select w.id,w.user_id,w.amount_points,w.payout_method,w.payout_details,
    w.status,w.admin_note,w.created_at,w.reviewed_at
  from public.withdrawal_requests w order by w.created_at desc;
end;
$$;

create or replace function public.admin_process_withdrawal(
 input_request_id uuid,input_new_status text,input_admin_note text default null
)
returns void language plpgsql security definer set search_path=public,auth
as $$
declare req public.withdrawal_requests%rowtype;
begin
  if auth.uid() is distinct from '759cc57e-4808-4513-9bbe-7d3772cd03a3'::uuid then
    raise exception 'Owner approval required for withdrawal processing' using errcode='42501';
  end if;
  if input_new_status not in ('approved','rejected','paid') then raise exception 'Invalid status'; end if;
  select * into req from public.withdrawal_requests where id=input_request_id for update;
  if not found then raise exception 'Withdrawal request not found'; end if;
  if req.status not in ('pending','approved') then raise exception 'Request is already closed'; end if;
  if input_new_status='paid' then
    if req.status<>'approved' then raise exception 'Approve the request before marking it paid'; end if;
    insert into public.wallet_transactions(user_id,transaction_type,amount,description)
    values(req.user_id,'debit',req.amount_points,'Withdrawal payout - request '||req.id::text);
  end if;
  update public.withdrawal_requests set status=input_new_status,
    admin_note=nullif(trim(coalesce(input_admin_note,'')),''),reviewed_at=now()
  where id=input_request_id;
end;
$$;

-- Task administration: task creation/assignment and review queue are separate grants.
create or replace function public.admin_list_tasks()
returns table (
 id uuid,title text,description text,reward_points bigint,action_url text,is_active boolean,
 assign_to_new_users boolean,expires_at timestamptz,assigned_count bigint,
 submitted_count bigint,approved_count bigint,created_at timestamptz,proof_type text
)
language plpgsql security definer set search_path=public,auth
as $$
begin
  perform public.dz_require_admin_permission('manage_tasks');
  return query
  select t.id,t.title,t.description,t.reward_points,t.action_url,t.is_active,t.assign_to_new_users,
    t.expires_at,count(a.id)::bigint,
    count(a.id) filter(where a.status='submitted')::bigint,
    count(a.id) filter(where a.status='approved')::bigint,t.created_at,t.proof_type
  from public.dz_tasks t left join public.dz_task_assignments a on a.task_id=t.id
  group by t.id order by t.created_at desc;
end;
$$;

drop function if exists public.admin_save_task(uuid,text,text,bigint,text,boolean,boolean,timestamptz,text);
create or replace function public.admin_save_task(
 p_task_id uuid,p_title text,p_description text,p_reward_points bigint,p_action_url text,
 p_is_active boolean,p_assign_to_new_users boolean,p_expires_at timestamptz,p_proof_type text default 'text'
)
returns uuid language plpgsql security definer set search_path=public,auth
as $$
declare saved_id uuid;
begin
  perform public.dz_require_admin_permission('manage_tasks');
  if p_title is null or length(trim(p_title)) not between 3 and 120 then raise exception 'Task title must be 3 to 120 characters'; end if;
  if p_reward_points is null or p_reward_points<0 or p_reward_points>1000000 then raise exception 'Reward must be between 0 and 1,000,000 points'; end if;
  if p_action_url is not null and length(trim(p_action_url))>1000 then raise exception 'Task URL is too long'; end if;
  if coalesce(p_proof_type,'text') not in ('text','image') then raise exception 'Invalid proof type'; end if;
  if p_task_id is null then
    insert into public.dz_tasks(title,description,reward_points,action_url,is_active,assign_to_new_users,expires_at,created_by,proof_type)
    values(trim(p_title),coalesce(p_description,''),p_reward_points,nullif(trim(coalesce(p_action_url,'')),''),coalesce(p_is_active,true),coalesce(p_assign_to_new_users,false),p_expires_at,auth.uid(),coalesce(p_proof_type,'text'))
    returning id into saved_id;
  else
    update public.dz_tasks set title=trim(p_title),description=coalesce(p_description,''),reward_points=p_reward_points,
      action_url=nullif(trim(coalesce(p_action_url,'')),''),is_active=coalesce(p_is_active,true),
      assign_to_new_users=coalesce(p_assign_to_new_users,false),expires_at=p_expires_at,
      proof_type=coalesce(p_proof_type,'text'),updated_at=now()
    where id=p_task_id returning id into saved_id;
    if saved_id is null then raise exception 'Task not found'; end if;
  end if;
  return saved_id;
end;
$$;

create or replace function public.admin_assign_task(p_task_id uuid,p_target text,p_user_ids uuid[] default null)
returns integer language plpgsql security definer set search_path=public,auth
as $$
declare assigned_count integer;
begin
  perform public.dz_require_admin_permission('manage_tasks');
  if p_target not in ('all','selected') then raise exception 'Invalid assignment target'; end if;
  if not exists(select 1 from public.dz_tasks where id=p_task_id and is_active=true
    and (expires_at is null or expires_at>now())) then raise exception 'Active task not found'; end if;
  if p_target='selected' and coalesce(array_length(p_user_ids,1),0)=0 then raise exception 'Select at least one user'; end if;
  insert into public.dz_task_assignments(task_id,user_id)
  select p_task_id,u.id from auth.users u
  where (p_target='all' or u.id=any(p_user_ids))
    and not exists(select 1 from public.dz_admin_users a where a.user_id=u.id)
  on conflict(task_id,user_id) do nothing;
  get diagnostics assigned_count=row_count;
  return assigned_count;
end;
$$;

create or replace function public.admin_list_task_submissions()
returns table (
 assignment_id uuid,task_id uuid,user_id uuid,title text,reward_points bigint,proof text,
 status text,assigned_at timestamptz,submitted_at timestamptz,username text,full_name text,email text,
 proof_type text,proof_image_path text
)
language plpgsql security definer set search_path=public,auth
as $$
begin
  perform public.dz_require_admin_permission('review_tasks');
  return query
  select a.id,t.id,a.user_id,t.title,t.reward_points,a.proof,a.status,a.assigned_at,
    a.submitted_at,p.username,p.full_name,u.email::text,t.proof_type,a.proof_image_path
  from public.dz_task_assignments a join public.dz_tasks t on t.id=a.task_id
  join auth.users u on u.id=a.user_id left join public.profiles p on p.id=a.user_id
  where a.status='submitted' order by a.submitted_at asc;
end;
$$;

-- The existing review RPC credits points immediately. Until a separate
-- recommendation/owner-approval flow is implemented, only the owner may call it.
create or replace function public.admin_review_task_submission(
 p_assignment_id uuid,p_decision text,p_admin_note text default null
)
returns void language plpgsql security definer set search_path=public,auth
as $$
declare a public.dz_task_assignments%rowtype; t public.dz_tasks%rowtype;
begin
  if auth.uid() is distinct from '759cc57e-4808-4513-9bbe-7d3772cd03a3'::uuid then
    raise exception 'Owner approval required before task rewards are credited' using errcode='42501';
  end if;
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
    if found then update public.wallets set points=points+t.reward_points,updated_at=now() where user_id=a.user_id; end if;
  end if;
  update public.dz_task_assignments set status=p_decision,
    admin_note=nullif(trim(coalesce(p_admin_note,'')),''),reviewed_at=now()
  where id=p_assignment_id;
end;
$$;

create or replace function public.admin_delete_task(p_task_id uuid)
returns void language plpgsql security definer set search_path=public,auth
as $$
begin
  perform public.dz_require_admin_permission('manage_tasks');
  update public.dz_tasks set is_active=false,assign_to_new_users=false,updated_at=now() where id=p_task_id;
  if not found then raise exception 'Task not found'; end if;
end;
$$;

-- Offer progress is a distinct read-only grant.
create or replace function public.admin_list_offer_progress(p_search text default null)
returns table (
 tracking_id uuid,user_id uuid,username text,full_name text,email text,provider text,
 offer_id text,offer_name text,goal_id text,status text,points numeric,started_at timestamptz,
 updated_at timestamptz,confirmed_at timestamptz,metadata jsonb
)
language plpgsql security definer set search_path=public,auth
as $$
declare search_value text:=lower(trim(coalesce(p_search,'')));
begin
  perform public.dz_require_admin_permission('view_offer_progress');
  return query
  select oct.id,oct.user_id,p.username,p.full_name,u.email::text,oct.provider,oct.offer_id,
    oct.offer_name,oct.goal_id,oct.status,oct.points,oct.started_at,oct.updated_at,
    oct.confirmed_at,oct.metadata
  from public.offer_completion_tracking oct join auth.users u on u.id=oct.user_id
  left join public.profiles p on p.id=oct.user_id
  where search_value='' or lower(coalesce(p.username,'')) like '%'||search_value||'%'
    or lower(coalesce(p.full_name,'')) like '%'||search_value||'%'
    or lower(coalesce(u.email,'')) like '%'||search_value||'%'
    or lower(oct.offer_name) like '%'||search_value||'%'
  order by oct.started_at desc limit 1000;
end;
$$;

-- Delegated task reviewers may read private proof images for submitted tasks.
drop policy if exists "Platform owner reads task proof images" on storage.objects;
drop policy if exists "Authorized reviewers read task proof images" on storage.objects;
create policy "Authorized reviewers read task proof images"
on storage.objects for select to authenticated
using (bucket_id='dz-task-proofs' and public.dz_has_admin_permission('review_tasks'));

-- Brand and banner storage write policies use separate grants.
drop policy if exists "DZ banner admin upload" on storage.objects;
create policy "DZ banner admin upload" on storage.objects for insert to authenticated
with check(bucket_id='dz-banners' and public.dz_has_admin_permission('manage_banners'));
drop policy if exists "DZ banner admin update" on storage.objects;
create policy "DZ banner admin update" on storage.objects for update to authenticated
using(bucket_id='dz-banners' and public.dz_has_admin_permission('manage_banners'))
with check(bucket_id='dz-banners' and public.dz_has_admin_permission('manage_banners'));
drop policy if exists "DZ banner admin delete" on storage.objects;
create policy "DZ banner admin delete" on storage.objects for delete to authenticated
using(bucket_id='dz-banners' and public.dz_has_admin_permission('manage_banners'));

drop policy if exists "DZ brand admin upload" on storage.objects;
create policy "DZ brand admin upload" on storage.objects for insert to authenticated
with check(bucket_id='dz-brand-assets' and public.dz_has_admin_permission('manage_brand'));
drop policy if exists "DZ brand admin update" on storage.objects;
create policy "DZ brand admin update" on storage.objects for update to authenticated
using(bucket_id='dz-brand-assets' and public.dz_has_admin_permission('manage_brand'))
with check(bucket_id='dz-brand-assets' and public.dz_has_admin_permission('manage_brand'));
drop policy if exists "DZ brand admin delete" on storage.objects;
create policy "DZ brand admin delete" on storage.objects for delete to authenticated
using(bucket_id='dz-brand-assets' and public.dz_has_admin_permission('manage_brand'));

-- Banner and brand RPCs are also guarded, not merely their page controls.
create or replace function public.admin_list_dz_banners()
returns table(id uuid,title text,image_url text,image_path text,link_url text,alt_text text,
 is_active boolean,sort_order integer,created_at timestamptz)
language plpgsql security definer set search_path=public,auth
as $$
begin
 perform public.dz_require_admin_permission('manage_banners');
 return query select b.id,b.title,b.image_url,b.image_path,b.link_url,b.alt_text,
  b.is_active,b.sort_order,b.created_at from public.dz_banners b
 order by b.sort_order asc,b.created_at desc;
end;
$$;

create or replace function public.admin_save_dz_banner(
 p_id uuid,p_title text,p_image_url text,p_image_path text,p_link_url text,
 p_alt_text text,p_is_active boolean,p_sort_order integer
)
returns uuid language plpgsql security definer set search_path=public,auth
as $$
declare saved_id uuid; active_count integer;
begin
 perform public.dz_require_admin_permission('manage_banners');
 if p_title is null or length(trim(p_title)) not between 2 and 120 then raise exception 'عنوان البنر مطلوب (2 إلى 120 حرفاً)'; end if;
 if p_sort_order is null or p_sort_order not between 0 and 1000 then raise exception 'ترتيب البنر غير صالح'; end if;
 if p_id is null and (p_image_url is null or length(trim(p_image_url))<8) then raise exception 'ارفع صورة البنر أولاً'; end if;
 if p_link_url is not null and length(trim(p_link_url))>2000 then raise exception 'رابط البنر طويل جداً'; end if;
 if p_link_url is not null and trim(p_link_url)<>'' and trim(p_link_url) !~* '^https?://' then raise exception 'رابط البنر يجب أن يبدأ بـ http أو https'; end if;
 if p_image_url is not null and trim(p_image_url) !~* '^https://' then raise exception 'رابط الصورة غير صالح'; end if;
 if coalesce(p_is_active,true) then
  select count(*) into active_count from public.dz_banners b where b.is_active=true and (p_id is null or b.id<>p_id);
  if active_count>=4 then raise exception 'الحد الأقصى أربعة بنرات مفعّلة'; end if;
 end if;
 if p_id is null then
  insert into public.dz_banners(title,image_url,image_path,link_url,alt_text,is_active,sort_order,created_by)
  values(trim(p_title),trim(p_image_url),p_image_path,nullif(trim(coalesce(p_link_url,'')),''),
   coalesce(nullif(trim(p_alt_text),''),'DZ Rewards'),coalesce(p_is_active,true),p_sort_order,auth.uid())
  returning id into saved_id;
 else
  update public.dz_banners set title=trim(p_title),image_url=coalesce(nullif(trim(p_image_url),''),image_url),
   image_path=coalesce(nullif(trim(p_image_path),''),image_path),link_url=nullif(trim(coalesce(p_link_url,'')),''),
   alt_text=coalesce(nullif(trim(p_alt_text),''),'DZ Rewards'),is_active=coalesce(p_is_active,true),
   sort_order=p_sort_order,updated_at=now() where id=p_id returning id into saved_id;
  if saved_id is null then raise exception 'Banner not found'; end if;
 end if;
 return saved_id;
end;
$$;

create or replace function public.admin_archive_dz_banner(p_id uuid)
returns void language plpgsql security definer set search_path=public,auth
as $$
begin
 perform public.dz_require_admin_permission('manage_banners');
 update public.dz_banners set is_active=false,updated_at=now() where id=p_id;
 if not found then raise exception 'Banner not found'; end if;
end;
$$;

create or replace function public.admin_save_dz_brand_settings(
 p_site_name text,p_logo_url text default null,p_icon_url text default null
)
returns void language plpgsql security definer set search_path=public,auth
as $$
begin
 perform public.dz_require_admin_permission('manage_brand');
 if p_site_name is null or length(trim(p_site_name)) not between 2 and 80 then
  raise exception 'اسم المنصة يجب أن يكون بين حرفين و80 حرفاً';
 end if;
 if p_logo_url is not null and (length(p_logo_url)>2000 or p_logo_url !~* '^https://') then raise exception 'رابط الشعار غير صالح'; end if;
 if p_icon_url is not null and (length(p_icon_url)>2000 or p_icon_url !~* '^https://') then raise exception 'رابط الأيقونة غير صالح'; end if;
 update public.dz_brand_settings set site_name=trim(p_site_name),
  logo_url=coalesce(nullif(trim(p_logo_url),''),logo_url),
  icon_url=coalesce(nullif(trim(p_icon_url),''),icon_url),updated_by=auth.uid(),updated_at=now()
 where id=1;
end;
$$;

-- Admin role and permission management stays strictly owner-only.
create or replace function public.admin_list_admins()
returns table(user_id uuid,email text,granted_at timestamptz,is_owner boolean)
language plpgsql security definer set search_path=public,auth
as $$
begin
 if auth.uid() is distinct from '759cc57e-4808-4513-9bbe-7d3772cd03a3'::uuid then
  raise exception 'Owner access required' using errcode='42501';
 end if;
 return query select a.user_id,u.email::text,a.created_at,
  (a.user_id='759cc57e-4808-4513-9bbe-7d3772cd03a3'::uuid)
 from public.dz_admin_users a join auth.users u on u.id=a.user_id order by a.created_at asc;
end;
$$;

-- Preserve grants for the authenticated application role after replacing functions.
revoke all on function public.admin_list_users() from public,anon;
revoke all on function public.admin_list_bans() from public,anon;
revoke all on function public.admin_set_user_ban(uuid,boolean,text) from public,anon;
revoke all on function public.admin_add_user_credit(uuid,bigint,text) from public,anon;
revoke all on function public.admin_list_withdrawal_requests() from public,anon;
revoke all on function public.admin_process_withdrawal(uuid,text,text) from public,anon;
revoke all on function public.admin_list_tasks() from public,anon;
revoke all on function public.admin_save_task(uuid,text,text,bigint,text,boolean,boolean,timestamptz,text) from public,anon;
revoke all on function public.admin_assign_task(uuid,text,uuid[]) from public,anon;
revoke all on function public.admin_list_task_submissions() from public,anon;
revoke all on function public.admin_review_task_submission(uuid,text,text) from public,anon;
revoke all on function public.admin_delete_task(uuid) from public,anon;
revoke all on function public.admin_list_offer_progress(text) from public,anon;
revoke all on function public.admin_list_dz_banners() from public,anon;
revoke all on function public.admin_save_dz_banner(uuid,text,text,text,text,text,boolean,integer) from public,anon;
revoke all on function public.admin_archive_dz_banner(uuid) from public,anon;
revoke all on function public.admin_save_dz_brand_settings(text,text,text) from public,anon;
grant execute on function public.admin_list_users() to authenticated;
grant execute on function public.admin_list_bans() to authenticated;
grant execute on function public.admin_set_user_ban(uuid,boolean,text) to authenticated;
grant execute on function public.admin_add_user_credit(uuid,bigint,text) to authenticated;
grant execute on function public.admin_list_withdrawal_requests() to authenticated;
grant execute on function public.admin_process_withdrawal(uuid,text,text) to authenticated;
grant execute on function public.admin_list_tasks() to authenticated;
grant execute on function public.admin_save_task(uuid,text,text,bigint,text,boolean,boolean,timestamptz,text) to authenticated;
grant execute on function public.admin_assign_task(uuid,text,uuid[]) to authenticated;
grant execute on function public.admin_list_task_submissions() to authenticated;
grant execute on function public.admin_review_task_submission(uuid,text,text) to authenticated;
grant execute on function public.admin_delete_task(uuid) to authenticated;
grant execute on function public.admin_list_offer_progress(text) to authenticated;
grant execute on function public.admin_list_dz_banners() to authenticated;
grant execute on function public.admin_save_dz_banner(uuid,text,text,text,text,text,boolean,integer) to authenticated;
grant execute on function public.admin_archive_dz_banner(uuid) to authenticated;
grant execute on function public.admin_save_dz_brand_settings(text,text,text) to authenticated;
