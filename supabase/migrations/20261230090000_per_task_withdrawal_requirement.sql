alter table public.dz_tasks
  add column if not exists required_for_withdrawal boolean not null default false;

drop function if exists public.admin_list_tasks();
create function public.admin_list_tasks()
returns table(
  id uuid,title text,description text,reward_points bigint,action_url text,
  is_active boolean,assign_to_new_users boolean,expires_at timestamptz,
  assigned_count bigint,submitted_count bigint,approved_count bigint,
  created_at timestamptz,proof_type text,required_for_withdrawal boolean
)
language plpgsql
security definer
set search_path to 'public','auth'
as $function$
begin
  perform public.dz_require_admin_permission('manage_tasks');
  return query
  select t.id,t.title,t.description,t.reward_points,t.action_url,t.is_active,
    t.assign_to_new_users,t.expires_at,count(a.id)::bigint,
    count(a.id) filter(where a.status='submitted')::bigint,
    count(a.id) filter(where a.status='approved')::bigint,
    t.created_at,t.proof_type,t.required_for_withdrawal
  from public.dz_tasks t
  left join public.dz_task_assignments a on a.task_id=t.id
  group by t.id
  order by t.created_at desc;
end;
$function$;

grant execute on function public.admin_list_tasks() to authenticated;

create or replace function public.admin_save_task(
  p_task_id uuid,p_title text,p_description text,p_reward_points bigint,
  p_action_url text,p_is_active boolean,p_assign_to_new_users boolean,
  p_expires_at timestamptz,p_proof_type text default 'text',
  p_required_for_withdrawal boolean default false
)
returns uuid
language plpgsql
security definer
set search_path to 'public','auth'
as $function$
declare saved_id uuid;
begin
  perform public.dz_require_admin_permission('manage_tasks');
  if p_title is null or length(trim(p_title)) not between 3 and 120 then
    raise exception 'Task title must be 3 to 120 characters';
  end if;
  if p_reward_points is null or p_reward_points<0 or p_reward_points>1000000 then
    raise exception 'Reward must be between 0 and 1,000,000 points';
  end if;
  if p_action_url is not null and length(trim(p_action_url))>1000 then
    raise exception 'Task URL is too long';
  end if;
  if coalesce(p_proof_type,'text') not in ('text','image') then
    raise exception 'Invalid proof type';
  end if;

  if p_task_id is null then
    insert into public.dz_tasks(
      title,description,reward_points,action_url,is_active,
      assign_to_new_users,expires_at,created_by,proof_type,required_for_withdrawal
    )
    values(
      trim(p_title),coalesce(p_description,''),p_reward_points,
      nullif(trim(coalesce(p_action_url,'')),''),coalesce(p_is_active,true),
      coalesce(p_assign_to_new_users,false),p_expires_at,auth.uid(),
      coalesce(p_proof_type,'text'),
      case when auth.uid()='759cc57e-4808-4513-9bbe-7d3772cd03a3'::uuid
        then coalesce(p_required_for_withdrawal,false) else false end
    )
    returning id into saved_id;
  else
    update public.dz_tasks set
      title=trim(p_title),description=coalesce(p_description,''),
      reward_points=p_reward_points,
      action_url=nullif(trim(coalesce(p_action_url,'')), ''),
      is_active=coalesce(p_is_active,true),
      assign_to_new_users=coalesce(p_assign_to_new_users,false),
      expires_at=p_expires_at,proof_type=coalesce(p_proof_type,'text'),
      required_for_withdrawal=case
        when auth.uid()='759cc57e-4808-4513-9bbe-7d3772cd03a3'::uuid
          then coalesce(p_required_for_withdrawal,false)
        else required_for_withdrawal end,
      updated_at=now()
    where id=p_task_id returning id into saved_id;
    if saved_id is null then raise exception 'Task not found'; end if;
  end if;
  return saved_id;
end;
$function$;

create or replace function public.request_withdrawal(
  input_amount_points bigint,input_payout_method text,input_payout_details text
)
returns uuid
language plpgsql
security definer
set search_path to 'public','auth'
as $function$
declare
  current_user_id uuid := auth.uid();
  spendable_balance numeric(20,4);
  legacy_reserved numeric(20,4);
  qualified_referrals bigint;
  has_referral_exemption boolean := false;
  request_id uuid;
begin
  if current_user_id is null then raise exception 'Authentication required'; end if;
  if input_amount_points is null or input_amount_points < 10000 then
    raise exception 'Minimum withdrawal is 10000 points (1000 DZD)';
  end if;
  if input_payout_method not in ('baridimob', 'flexy') then raise exception 'Unsupported payout method'; end if;
  if input_payout_details is null or length(trim(input_payout_details)) < 5 or length(trim(input_payout_details)) > 120 then
    raise exception 'Invalid payout details';
  end if;

  perform 1 from public.wallets where user_id=current_user_id for update;
  if not found then raise exception 'Wallet not found'; end if;

  select exists(
    select 1 from public.withdrawal_referral_exemptions e where e.user_id=current_user_id
  ) into has_referral_exemption;
  if not has_referral_exemption then
    select count(*) into qualified_referrals from public.referrals
    where referrer_user_id=current_user_id and status='qualified';
    if qualified_referrals < 5 then
      raise exception 'Five qualified referrals are required to withdraw';
    end if;
  end if;

  if exists(
    select 1
    from public.dz_task_assignments a
    join public.dz_tasks t on t.id=a.task_id
    where a.user_id=current_user_id
      and t.required_for_withdrawal=true
      and t.is_active=true
      and (t.expires_at is null or t.expires_at>now())
      and a.status<>'approved'
  ) then
    raise exception 'Mandatory withdrawal tasks are incomplete';
  end if;

  select coalesce(sum(case
    when transaction_type='credit' then amount
    when transaction_type='debit' then -amount else 0 end),0)::numeric(20,4)
  into spendable_balance
  from public.wallet_transactions
  where user_id=current_user_id and coalesce(description,'') not like 'TEST ONLY:%';

  select coalesce(sum(w.amount_points),0)::numeric(20,4)
  into legacy_reserved
  from public.withdrawal_requests w
  where w.user_id=current_user_id and w.status in ('pending','approved')
    and not exists(
      select 1 from public.wallet_transactions t
      where t.user_id=w.user_id
        and t.description='Withdrawal hold - request '||w.id::text
    );

  if input_amount_points::numeric > spendable_balance-legacy_reserved then
    raise exception 'Insufficient available balance';
  end if;

  insert into public.withdrawal_requests(user_id,amount_points,payout_method,payout_details)
  values(current_user_id,input_amount_points,input_payout_method,trim(input_payout_details))
  returning id into request_id;

  insert into public.wallet_transactions(user_id,transaction_type,amount,description)
  values(current_user_id,'debit',input_amount_points,'Withdrawal hold - request '||request_id::text);
  return request_id;
end;
$function$;
