-- Advisor fix: pin search_path on the trigger function and keep it off the public API.
alter function public.forbid_update_delete() set search_path = '';
revoke execute on function public.forbid_update_delete() from public, anon, authenticated;
