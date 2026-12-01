-- Locks for background jobs of the assist function (review 1.12.2026, P0-1).
-- The embedding lock was written to app_settings, whose key list rejects it, so it never worked.
-- Additive only: a small lock table and two functions, locked like every other table.

create table public.job_locks (
  name text primary key,
  locked_until timestamptz not null,
  updated_at timestamptz not null default now()
);
alter table public.job_locks enable row level security;
revoke all on table public.job_locks from anon, authenticated;

-- Takes the lock in one statement, only if it is free or expired. Returns true when this caller got it.
create function public.try_job_lock(p_name text, p_seconds integer)
returns boolean
language plpgsql
set search_path = public
as $$
declare
  got boolean;
begin
  insert into job_locks (name, locked_until)
  values (p_name, now() + make_interval(secs => p_seconds))
  on conflict (name) do update
    set locked_until = excluded.locked_until, updated_at = now()
    where job_locks.locked_until <= now()
  returning true into got;
  return coalesce(got, false);
end;
$$;

-- Sets the lock unconditionally: 0 seconds frees it, 60 seconds pauses the job after a rate limit.
create function public.set_job_lock(p_name text, p_seconds integer)
returns void
language sql
set search_path = public
as $$
  insert into job_locks (name, locked_until)
  values (p_name, now() + make_interval(secs => p_seconds))
  on conflict (name) do update set locked_until = excluded.locked_until, updated_at = now();
$$;

revoke execute on function public.try_job_lock(text, integer) from public, anon, authenticated;
revoke execute on function public.set_job_lock(text, integer) from public, anon, authenticated;
grant execute on function public.try_job_lock(text, integer) to service_role;
grant execute on function public.set_job_lock(text, integer) to service_role;
