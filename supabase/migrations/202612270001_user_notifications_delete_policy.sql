-- Allow signed-in users to delete only their own notification rows.
-- RLS is already enabled on public.user_notifications.
create policy "Users delete own notifications"
on public.user_notifications
for delete
to authenticated
using ((select auth.uid()) = user_id);
