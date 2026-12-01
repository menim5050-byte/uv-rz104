-- Chat support: app settings (Gemini key entered from the app), admin one-time tokens,
-- vector search over manual chunks, and an atomic daily question counter.
-- Everything stays locked: RLS on, no policies, no grants to anon/authenticated. Only Edge Functions use these.

create table app_settings (
  key text primary key check (key in ('gemini_api_key', 'gemini_model')),
  value text not null,
  updated_by text,
  updated_at timestamptz not null default now()
);

-- Short-lived tokens for loading content from the private repository (stored as SHA-256 hashes only).
create table admin_tokens (
  token_hash text primary key,
  purpose text not null,
  expires_at timestamptz not null
);

alter table public.app_settings enable row level security;
alter table public.admin_tokens enable row level security;
revoke all on table public.app_settings from anon, authenticated;
revoke all on table public.admin_tokens from anon, authenticated;

-- Nearest manual chunks to a question embedding (cosine distance).
create function match_doc_chunks(query_embedding extensions.vector(768), match_count integer default 8)
returns table (
  id text,
  source_document_id text,
  section text,
  title text,
  page_start integer,
  page_end integer,
  text text,
  role actor_role,
  source_type source_type,
  verification_status verification_status,
  has_contradiction boolean,
  contradiction_note text,
  similarity double precision
)
language sql stable
set search_path = public, extensions
as $$
  select c.id, c.source_document_id, c.section, c.title, c.page_start, c.page_end, c.text, c.role,
         c.source_type, c.verification_status, c.has_contradiction, c.contradiction_note,
         1 - (c.embedding <=> query_embedding) as similarity
  from doc_chunks c
  where c.embedding is not null
  order by c.embedding <=> query_embedding
  limit match_count;
$$;

-- Adds one question for this device today (Israel time). Returns the new count, or -1 when the limit is reached.
create function bump_usage(p_device text, p_limit integer)
returns integer
language plpgsql
set search_path = public
as $$
declare
  c integer;
  d date := (now() at time zone 'Asia/Jerusalem')::date;
begin
  insert into usage_daily (device_id, day, count) values (p_device, d, 1)
  on conflict (device_id, day) do update set count = usage_daily.count + 1
    where usage_daily.count < p_limit
  returning count into c;
  return coalesce(c, -1);
end;
$$;

revoke execute on function match_doc_chunks(extensions.vector, integer) from public, anon, authenticated;
revoke execute on function bump_usage(text, integer) from public, anon, authenticated;
grant execute on function match_doc_chunks(extensions.vector, integer) to service_role;
grant execute on function bump_usage(text, integer) to service_role;
