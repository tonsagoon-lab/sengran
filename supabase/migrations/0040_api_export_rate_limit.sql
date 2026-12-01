-- Rate limiter + user email lookup for /api/export/listings
-- Partner (taladkub.com) hits this endpoint with x-api-key; we store SHA-256 hash of the key
-- so a table leak does not expose the raw key.

create table if not exists api_rate_limits (
  api_key_hash text not null,
  window_minute bigint not null,
  request_count int not null default 0,
  created_at timestamptz not null default now(),
  primary key (api_key_hash, window_minute)
);

alter table api_rate_limits enable row level security;
-- No policies — only service_role (which bypasses RLS) may read/write.

-- Atomic increment-and-check. Fixed 1-minute window.
create or replace function check_api_rate_limit(p_key_hash text, p_max_per_min int)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  current_minute bigint := floor(extract(epoch from now()) / 60)::bigint;
  current_count int;
begin
  insert into api_rate_limits (api_key_hash, window_minute, request_count)
  values (p_key_hash, current_minute, 1)
  on conflict (api_key_hash, window_minute)
  do update set request_count = api_rate_limits.request_count + 1
  returning request_count into current_count;

  return current_count <= p_max_per_min;
end;
$$;

revoke all on function check_api_rate_limit(text, int) from public;
grant execute on function check_api_rate_limit(text, int) to service_role;

-- Batch email lookup for export poster matching. Returns only id+email,
-- never password_hash or other auth.users fields.
create or replace function get_user_emails(p_user_ids uuid[])
returns table(id uuid, email text)
language sql
security definer
set search_path = public, auth
as $$
  select u.id, u.email::text
  from auth.users u
  where u.id = any(p_user_ids);
$$;

revoke all on function get_user_emails(uuid[]) from public;
grant execute on function get_user_emails(uuid[]) to service_role;

-- Housekeeping. Call manually or from a cron to trim old windows.
create or replace function cleanup_old_rate_limits()
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  current_minute bigint := floor(extract(epoch from now()) / 60)::bigint;
  deleted_count int;
begin
  delete from api_rate_limits
  where window_minute < current_minute - 60;
  get diagnostics deleted_count = row_count;
  return deleted_count;
end;
$$;

revoke all on function cleanup_old_rate_limits() from public;
grant execute on function cleanup_old_rate_limits() to service_role;
