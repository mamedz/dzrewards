-- Allow only the verified platform owner to remove community messages for everyone.
-- Regular members retain the existing policy that lets them delete only their own messages.
drop policy if exists "Platform owner can delete any community message" on public.community_messages;
create policy "Platform owner can delete any community message"
  on public.community_messages
  for delete
  to authenticated
  using (auth.uid() = '759cc57e-4808-4513-9bbe-7d3772cd03a3'::uuid);
