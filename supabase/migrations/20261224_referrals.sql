-- DZ Rewards referral foundation
-- Apply this migration in the Supabase SQL Editor on the existing project.

create table if not exists public.referral_codes (
  user_id uuid primary key references auth.users(id) on delete cascade,
  code text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists public.referrals (
  id uuid primary key default gen_random_uuid(),
  referrer_user_id uuid not null references auth.users(id) on delete cascade,
  referred_user_id uuid not null unique references auth.users(id) on delete cascade,
  referral_code text not null,
  status text not null default 'pending'
    check (status in ('pending', 'qualified', 'rejected')),
  qualified_at timestamptz,
  created_at timestamptz not null default now(),
  constraint referrals_no_self_referral check (referrer_user_id <> referred_user_id)
);

create index if not exists referrals_referrer_user_id_idx
  on public.referrals(referrer_user_id);

alter table public.referral_codes enable row level security;
alter table public.referrals enable row level security;

drop policy if exists "Users can view own referral code" on public.referral_codes;
create policy "Users can view own referral code"
  on public.referral_codes for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can view referrals they sent" on public.referrals;
create policy "Users can view referrals they sent"
  on public.referrals for select
  to authenticated
  using (auth.uid() = referrer_user_id);

create or replace function public.ensure_my_referral_code()
returns text
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  current_user_id uuid := auth.uid();
  generated_code text;
  existing_code text;
begin
  if current_user_id is null then
    raise exception 'Authentication required';
  end if;

  select code into existing_code
  from public.referral_codes
  where user_id = current_user_id;

  if existing_code is not null then
    return existing_code;
  end if;

  generated_code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));

  insert into public.referral_codes(user_id, code)
  values (current_user_id, generated_code)
  on conflict (user_id) do nothing;

  select code into existing_code
  from public.referral_codes
  where user_id = current_user_id;

  return existing_code;
end;
$$;

create or replace function public.claim_referral_code(input_code text)
returns boolean
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  current_user_id uuid := auth.uid();
  referrer_id uuid;
begin
  if current_user_id is null then
    raise exception 'Authentication required';
  end if;

  if input_code is null or length(trim(input_code)) = 0 then
    return false;
  end if;

  select user_id into referrer_id
  from public.referral_codes
  where code = upper(trim(input_code));

  if referrer_id is null or referrer_id = current_user_id then
    return false;
  end if;

  insert into public.referrals(referrer_user_id, referred_user_id, referral_code)
  values (referrer_id, current_user_id, upper(trim(input_code)))
  on conflict (referred_user_id) do nothing;

  return found;
end;
$$;

revoke all on function public.ensure_my_referral_code() from public;
revoke all on function public.claim_referral_code(text) from public;
grant execute on function public.ensure_my_referral_code() to authenticated;
grant execute on function public.claim_referral_code(text) to authenticated;

-- Rewards are intentionally not credited by this migration.
