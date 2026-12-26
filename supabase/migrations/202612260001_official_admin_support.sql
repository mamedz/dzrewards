-- DZ Rewards official support inbox and withdrawal alerts.
-- Apply only after reviewing this migration; it is intentionally separate from existing migrations.

create table if not exists public.admin_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  message text not null check (length(trim(message)) between 1 and 2000),
  created_at timestamptz not null default now(),
  read_at timestamptz
);

create index if not exists admin_messages_user_created_idx
  on public.admin_messages(user_id, created_at desc);

alter table public.admin_messages enable row level security;
revoke all on public.admin_messages from anon, authenticated;
grant select, insert on public.admin_messages to authenticated;
grant update (read_at) on public.admin_messages to authenticated;

drop policy if exists "Support participants read messages" on public.admin_messages;
create policy "Support participants read messages"
  on public.admin_messages for select to authenticated
  using (auth.uid() = user_id or public.is_current_user_admin());

drop policy if exists "Users and admins send support messages" on public.admin_messages;
create policy "Users and admins send support messages"
  on public.admin_messages for insert to authenticated
  with check (
    sender_id = auth.uid()
    and (
      (public.is_current_user_admin() and user_id <> auth.uid())
      or
      (not public.is_current_user_admin() and user_id = auth.uid()
        and exists (select 1 from public.dz_admin_users))
    )
  );

drop policy if exists "Participants mark support messages read" on public.admin_messages;
create policy "Participants mark support messages read"
  on public.admin_messages for update to authenticated
  using (auth.uid() = user_id or public.is_current_user_admin())
  with check (auth.uid() = user_id or public.is_current_user_admin());

-- Add notification types used by support and withdrawal workflows.
alter table public.user_notifications
  drop constraint if exists user_notifications_notification_type_check;
alter table public.user_notifications
  add constraint user_notifications_notification_type_check
  check (notification_type in (
    'general', 'task_completed', 'system', 'admin_message',
    'withdrawal_new', 'withdrawal_update'
  ));

-- Every new withdrawal creates an alert for every registered administrator.
create or replace function public.notify_admin_new_withdrawal()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  admin_record record;
begin
  for admin_record in select user_id from public.dz_admin_users loop
    insert into public.user_notifications(
      user_id, title, message, notification_type, related_reference
    ) values (
      admin_record.user_id,
      'طلب سحب جديد',
      'وصل طلب سحب جديد بقيمة ' || new.amount_points::text ||
        ' نقطة عبر ' ||
        case when new.payout_method = 'baridimob' then 'بريدي موب' else 'فليكسي' end ||
        '. افتح لوحة الإدارة لمراجعته.',
      'withdrawal_new',
      new.id::text
    );
  end loop;
  return new;
end;
$$;

drop trigger if exists trg_notify_admin_new_withdrawal on public.withdrawal_requests;
create trigger trg_notify_admin_new_withdrawal
after insert on public.withdrawal_requests
for each row execute function public.notify_admin_new_withdrawal();

-- Notify the user when an administrator changes the withdrawal status.
create or replace function public.notify_user_withdrawal_status()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  status_title text;
  status_message text;
begin
  if new.status is distinct from old.status then
    status_title := case new.status
      when 'approved' then 'تمت الموافقة على طلب السحب'
      when 'rejected' then 'تم رفض طلب السحب'
      when 'paid' then 'تم تنفيذ طلب السحب'
      else 'تحديث طلب السحب'
    end;
    status_message := case new.status
      when 'approved' then 'تمت الموافقة على طلبك بقيمة ' || new.amount_points::text || ' نقطة.'
      when 'rejected' then 'تم رفض طلبك بقيمة ' || new.amount_points::text || ' نقطة. تم التعامل مع النقاط المحجوزة وفق حالة الطلب.'
      when 'paid' then 'تم تأكيد تنفيذ الدفع لطلبك بقيمة ' || new.amount_points::text || ' نقطة.'
      else 'تم تحديث حالة طلب السحب الخاص بك.'
    end;
    if nullif(trim(coalesce(new.admin_note, '')), '') is not null then
      status_message := status_message || ' ملاحظة الإدارة: ' || trim(new.admin_note);
    end if;
    insert into public.user_notifications(
      user_id, title, message, notification_type, related_reference
    ) values (
      new.user_id, status_title, status_message,
      'withdrawal_update', new.id::text
    );
  end if;
  return new;
end;
$$;

drop trigger if exists trg_notify_user_withdrawal_status on public.withdrawal_requests;
create trigger trg_notify_user_withdrawal_status
after update of status on public.withdrawal_requests
for each row execute function public.notify_user_withdrawal_status();

-- Notify the other side when a support message is sent.
create or replace function public.notify_support_message()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  admin_record record;
begin
  if public.is_current_user_admin() then
    insert into public.user_notifications(
      user_id, title, message, notification_type, related_reference
    ) values (
      new.user_id, 'رد جديد من الإدارة',
      'وصلتك رسالة جديدة من إدارة DZ Rewards. افتح مركز الرسائل.',
      'admin_message', new.user_id::text
    );
  else
    for admin_record in select user_id from public.dz_admin_users loop
      insert into public.user_notifications(
        user_id, title, message, notification_type, related_reference
      ) values (
        admin_record.user_id, 'رسالة دعم جديدة',
        'وصلت رسالة دعم جديدة من أحد المستخدمين. افتح مركز الرسائل.',
        'admin_message', new.user_id::text
      );
    end loop;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_notify_support_message on public.admin_messages;
create trigger trg_notify_support_message
after insert on public.admin_messages
for each row execute function public.notify_support_message();
