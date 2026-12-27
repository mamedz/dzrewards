-- Reject known disposable email providers at the database boundary.
-- This applies to Supabase Auth signups from the website and direct Auth API calls.
create table if not exists public.disposable_email_domains (
  domain text primary key,
  created_at timestamptz not null default now(),
  notes text
);

insert into public.disposable_email_domains(domain, notes) values
('10minutemail.com','Disposable email provider'),
('10minutemail.net','Disposable email provider'),
('10minutemail.org','Disposable email provider'),
('guerrillamail.com','Disposable email provider'),
('guerrillamail.net','Disposable email provider'),
('guerrillamail.org','Disposable email provider'),
('sharklasers.com','Disposable email provider'),
('grr.la','Disposable email provider'),
('mailinator.com','Disposable email provider'),
('mailinator.net','Disposable email provider'),
('yopmail.com','Disposable email provider'),
('yopmail.fr','Disposable email provider'),
('getnada.com','Disposable email provider'),
('nada.email','Disposable email provider'),
('tempmail.com','Disposable email provider'),
('temp-mail.org','Disposable email provider'),
('temp-mail.io','Disposable email provider'),
('emailondeck.com','Disposable email provider'),
('throwawaymail.com','Disposable email provider'),
('dispostable.com','Disposable email provider'),
('fakeinbox.com','Disposable email provider'),
('maildrop.cc','Disposable email provider'),
('trashmail.com','Disposable email provider'),
('trashmail.net','Disposable email provider'),
('trashmail.org','Disposable email provider'),
('mailnesia.com','Disposable email provider'),
('mintemail.com','Disposable email provider'),
('mohmal.com','Disposable email provider'),
('minuteinbox.com','Disposable email provider'),
('tempail.com','Disposable email provider'),
('discard.email','Disposable email provider'),
('burnermail.io','Disposable email provider'),
('inboxkitten.com','Disposable email provider'),
('mailcatch.com','Disposable email provider'),
('mailnull.com','Disposable email provider'),
('spamgourmet.com','Disposable email provider'),
('mytemp.email','Disposable email provider'),
('tempr.email','Disposable email provider'),
('emailfake.com','Disposable email provider'),
('crazymailing.com','Disposable email provider'),
('harakirimail.com','Disposable email provider'),
('jetable.org','Disposable email provider'),
('mail-temporaire.fr','Disposable email provider'),
('tmpmail.org','Disposable email provider'),
('tmpmail.net','Disposable email provider'),
('tmpeml.com','Disposable email provider'),
('tmail.ws','Disposable email provider'),
('tempmailo.com','Disposable email provider')
on conflict (domain) do nothing;

alter table public.disposable_email_domains enable row level security;
revoke all on public.disposable_email_domains from anon, authenticated;

create or replace function public.reject_disposable_auth_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  email_domain text;
begin
  email_domain := lower(split_part(coalesce(new.email, ''), '@', 2));

  if email_domain = '' or position('@' in coalesce(new.email, '')) = 0 then
    raise exception 'A valid email address is required.';
  end if;

  if exists (
    select 1
    from public.disposable_email_domains d
    where email_domain = lower(trim(d.domain))
       or email_domain like '%.' || lower(trim(d.domain))
  ) then
    raise exception 'Disposable email addresses are not allowed. Please use a permanent email address.';
  end if;

  return new;
end;
$$;

drop trigger if exists reject_disposable_auth_email on auth.users;
create trigger reject_disposable_auth_email
before insert or update of email on auth.users
for each row execute function public.reject_disposable_auth_email();

revoke all on function public.reject_disposable_auth_email() from public, anon, authenticated;
