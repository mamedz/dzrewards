-- Restrict trigger-only SECURITY DEFINER functions from direct Data API invocation.
-- PostgreSQL triggers continue to invoke these functions through their owning triggers.
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.create_profile_for_new_auth_user() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.set_community_message_author() FROM PUBLIC, anon, authenticated;
