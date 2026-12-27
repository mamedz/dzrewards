create or replace function public.my_withdrawal_referral_exemption()
returns boolean
language sql stable security definer
set search_path = public, auth
as $function$
  select auth.uid() is not null and exists (
    select 1 from public.withdrawal_referral_exemptions e where e.user_id = auth.uid()
  );
$function$;
revoke all on function public.my_withdrawal_referral_exemption() from public, anon;
grant execute on function public.my_withdrawal_referral_exemption() to authenticated;