-- Enforce delegated support and notification permissions in the database.
-- Policy names and table columns were verified against the connected production schema.
-- This migration is committed to the PR branch only; it is not applied to production.

-- Support messages: users can read their own conversation; staff need manage_messages.
drop policy if exists "Support participants read messages" on public.admin_messages;
create policy "Support participants read messages"
on public.admin_messages for select to authenticated
using (
  auth.uid() = user_id
  or public.dz_has_admin_permission('manage_messages')
);

-- A normal user may open or continue their own support conversation.
-- Delegated support staff may reply to another user's conversation.
drop policy if exists "Users and admins send support messages" on public.admin_messages;
create policy "Users and admins send support messages"
on public.admin_messages for insert to authenticated
with check (
  sender_id = auth.uid()
  and (
    (user_id = auth.uid() and not public.dz_has_admin_permission('manage_messages'))
    or
    (user_id <> auth.uid() and public.dz_has_admin_permission('manage_messages'))
  )
);

-- Both participants can mark messages in their own conversation as read.
-- Cross-user inbox updates require the explicit support permission.
drop policy if exists "Participants mark support messages read" on public.admin_messages;
create policy "Participants mark support messages read"
on public.admin_messages for update to authenticated
using (
  auth.uid() = user_id
  or public.dz_has_admin_permission('manage_messages')
)
with check (
  auth.uid() = user_id
  or public.dz_has_admin_permission('manage_messages')
);

-- Keep authenticated column-level UPDATE grant limited to read_at.
-- Existing production grants already follow this restriction; assert it explicitly.
revoke update on public.admin_messages from authenticated;
grant update (read_at) on public.admin_messages to authenticated;

-- Notification sending is a delegated capability, not a generic admin capability.
create or replace function public.admin_send_notification(
  p_title text,
  p_message text,
  p_user_ids uuid[] default null
)
returns integer
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  inserted_count integer;
begin
  perform public.dz_require_admin_permission('manage_notifications');

  if p_title is null or length(trim(p_title)) not between 1 and 120
     or p_message is null or length(trim(p_message)) not between 1 and 2000 then
    raise exception 'Invalid notification title or message';
  end if;

  if p_user_ids is null or cardinality(p_user_ids) = 0 then
    insert into public.user_notifications(user_id,title,message,notification_type)
    select id,trim(p_title),trim(p_message),'general'
    from auth.users;
  else
    insert into public.user_notifications(user_id,title,message,notification_type)
    select distinct u.id,trim(p_title),trim(p_message),'general'
    from auth.users u
    where u.id = any(p_user_ids);
  end if;

  get diagnostics inserted_count = row_count;
  return inserted_count;
end;
$$;

revoke all on function public.admin_send_notification(text,text,uuid[]) from public, anon;
grant execute on function public.admin_send_notification(text,text,uuid[]) to authenticated;
