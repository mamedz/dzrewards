drop policy if exists "Users and admins send support messages" on public.admin_messages;
create policy "Users and admins send support messages"
on public.admin_messages
for insert to authenticated
with check (
  sender_id = auth.uid()
  and (
    (public.is_current_user_admin() and user_id <> auth.uid())
    or
    (not public.is_current_user_admin() and user_id = auth.uid())
  )
);
