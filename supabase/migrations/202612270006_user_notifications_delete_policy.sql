-- Allow authenticated users to delete only their own notifications.
-- Idempotent so this migration is safe if the policy was applied manually before.
alter table public.user_notifications enable row level security;

do $$
begin
  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'user_notifications'
      and policyname = 'Users delete own notifications'
  ) then
    create policy "Users delete own notifications"
      on public.user_notifications
      for delete
      to authenticated
      using ((select auth.uid()) = user_id);
  end if;
end
$$;
