-- UV RZ104 – initial schema (Gate 3, approved 1.12.2026)
-- Schema only. No manual content, no site values: those are loaded from the private content repository.
-- Every table has RLS enabled with NO policies: only Edge Functions (service role) read and write.

create extension if not exists vector with schema extensions;

-- ---------- Enums ----------
create type verification_status as enum ('verified', 'partially_verified', 'unverified');
create type source_type as enum ('manufacturer', 'hebrew_guide', 'field_note');
create type severity as enum ('none', 'caution', 'warning', 'shutdown', 'log_only', 'user_defined');
create type actor_role as enum ('operator', 'authorized', 'electrician', 'atlantium');
create type safety_gate as enum ('none', 'electrical_isolation', 'pressure_release', 'hot_lamp', 'uv_exposure');
create type event_category as enum ('dose', 'flow', 'uvt', 'temp', 'lamp', 'power_comm', 'calibration', 'info');
create type coverage_type as enum ('chapter', 'voltage_table', 'mapped', 'calibration', 'info');
create type site_value_status as enum ('not_set', 'entered', 'verified');
create type site_value_source as enum ('commissioning_report', 'hmi_photo', 'manual_entry');
create type maintenance_interval as enum ('weekly', 'monthly', 'yearly', 'as_needed');

-- ---------- Reference content ----------
create table source_documents (
  id text primary key,                         -- e.g. 'pe12a000e'
  code text not null,                          -- e.g. 'PE12A000E'
  title text not null,
  revision text,
  language text,
  model_scope text,
  pages integer,
  verification_status verification_status not null default 'partially_verified',
  notes text,
  created_at timestamptz not null default now()
);

create table unit_profile (
  id smallint primary key default 1 check (id = 1),   -- single row
  model text not null check (model = 'RZ104'),
  serial_number text,
  lamp_count integer not null check (lamp_count > 0),
  ballast_count integer check (ballast_count > 0),
  ballast_version text,
  has_ultrasonic_cleaner boolean,
  controller text,
  hmi_version text,
  updated_at timestamptz not null default now()
);

create table site_values (
  key text primary key check (key in ('min_dose', 'set_for_dose', 'max_dose', 'min_flow', 'max_flow', 'flow_delay', 'min_uvt', 'max_temp')),
  value numeric,
  unit text not null,
  status site_value_status not null default 'not_set',
  source site_value_source,
  entered_by text,
  entered_at timestamptz,
  source_document_id text references source_documents (id),
  note text,
  -- no defaults: a value exists only when someone entered it, with its source
  constraint site_value_consistency check (
    (status = 'not_set' and value is null)
    or (status <> 'not_set' and value is not null and source is not null and entered_by is not null and entered_at is not null)
  )
);

create table fault_trees (
  key text primary key,                        -- 'event:14' | 'voltage:300'
  title_he text not null,
  meaning_he text not null,
  severity severity not null,
  disinfection_note_he text not null,
  first_action_he text not null,
  return_to_normal_he text not null,
  is_mapped boolean not null default false,
  mapping_note text,
  source_document_id text not null references source_documents (id),
  pages text not null,
  source_type source_type not null default 'manufacturer',
  verification_status verification_status not null default 'partially_verified',
  updated_at timestamptz not null default now(),
  constraint mapped_trees_unverified check (not is_mapped or verification_status <> 'partially_verified')
);

create table fault_tree_steps (
  id text primary key,
  tree_key text not null references fault_trees (key) on delete cascade,
  step_order integer not null check (step_order > 0),
  role actor_role not null,
  instruction_he text not null,
  check_question_he text,
  answer_type text not null check (answer_type in ('yes_no', 'value', 'none')),
  on_yes text,                                 -- step id | 'resolved' | 'stop_service'
  on_no text,
  safety_gate safety_gate not null default 'none',
  is_setting_check boolean not null default false,
  source_document_id text not null references source_documents (id),
  pages text not null,
  source_type source_type not null default 'manufacturer',
  verification_status verification_status not null default 'partially_verified',
  contradiction_note text,
  unique (tree_key, step_order)
);

create table event_codes (
  code integer primary key,
  event_log_text text not null,
  popup_title text,
  popup_message text,
  manual_type text,                            -- the "Type" column as written in the manual
  severity severity not null,
  category event_category not null,
  name_he text not null,
  meaning_he text not null,
  coverage coverage_type not null,
  mapped_to_code integer references event_codes (code),
  tree_key text references fault_trees (key),
  source_document_id text not null references source_documents (id),
  pages text not null,
  verification_status verification_status not null default 'partially_verified'
);

create table voltage_codes (
  code integer primary key,                    -- 0, 50, 100 ... 600
  tolerance integer not null,                  -- ±24 or ±50
  turn_off_reason text not null,
  valid_for_ballast_version text not null default 'C',
  tree_key text references fault_trees (key),
  source_document_id text not null references source_documents (id),
  pages text not null,
  verification_status verification_status not null default 'partially_verified'
);

create table procedures (
  key text primary key,
  title_he text not null,
  role actor_role not null,
  condition text check (condition is null or condition = 'if_ultrasonic_installed'),
  safety_gates safety_gate[] not null default '{}',
  tools_he text[] not null default '{}',
  part_numbers text[] not null default '{}',
  source_document_id text not null references source_documents (id),
  pages text not null,
  source_type source_type not null default 'manufacturer',
  verification_status verification_status not null default 'partially_verified'
);

create table procedure_steps (
  id text primary key,
  procedure_key text not null references procedures (key) on delete cascade,
  step_order integer not null check (step_order > 0),
  instruction_he text not null,
  caution_he text,
  figure_page integer,
  source_document_id text not null references source_documents (id),
  pages text not null,
  source_type source_type not null default 'manufacturer',
  verification_status verification_status not null default 'partially_verified',
  contradiction_note text,
  unique (procedure_key, step_order)
);

create table parts (
  part_number text primary key,
  description text not null,
  category text not null check (category in ('consumable', 'spare')),
  source_document_id text not null references source_documents (id),
  pages text not null,
  verification_status verification_status not null default 'partially_verified'
);

create table maintenance_tasks (
  id text primary key,
  title_he text not null,
  interval maintenance_interval not null,
  role actor_role not null,
  procedure_key text references procedures (key),
  note_he text,
  source_document_id text not null references source_documents (id),
  pages text not null,
  verification_status verification_status not null default 'partially_verified',
  contradiction_note text
);

create table doc_chunks (
  id text primary key,
  source_document_id text not null references source_documents (id),
  section text,
  title text,
  page_start integer not null,
  page_end integer not null check (page_end >= page_start),
  text text not null,
  codes integer[] not null default '{}',
  components text[] not null default '{}',
  role actor_role,
  source_type source_type not null default 'manufacturer',
  verification_status verification_status not null default 'partially_verified',
  has_contradiction boolean not null default false,
  contradiction_note text,
  embedding extensions.vector(768)               -- embedding model to be confirmed at load time
);

create index doc_chunks_embedding_idx on doc_chunks using hnsw (embedding extensions.vector_cosine_ops);
create index doc_chunks_codes_idx on doc_chunks using gin (codes);

create table field_notes (
  id uuid primary key default gen_random_uuid(),
  target_type text not null check (target_type in ('tree', 'step', 'procedure')),
  target_id text not null,
  text_he text not null,
  approved boolean not null default false,
  created_at timestamptz not null default now()
);

-- ---------- Work logs (append-only) ----------
create table event_log (
  id uuid primary key default gen_random_uuid(),
  client_id text not null unique,              -- de-duplicates offline re-sends
  code integer,
  occurred_at timestamptz not null,
  readings jsonb not null default '{}',
  steps_taken jsonb not null default '[]',
  outcome text not null check (outcome in ('resolved', 'escalated', 'open')),
  parts_replaced text[] not null default '{}',
  done_by_name text not null,
  device_id text not null,
  corrects_id uuid references event_log (id),  -- a correction is a new row
  created_at timestamptz not null default now()
);

create table maintenance_log (
  id uuid primary key default gen_random_uuid(),
  client_id text not null unique,
  task_id text not null references maintenance_tasks (id),
  done_at timestamptz not null,
  done_by_name text not null,
  note text,
  device_id text not null,
  corrects_id uuid references maintenance_log (id),
  created_at timestamptz not null default now()
);

create table lamp_records (
  id uuid primary key default gen_random_uuid(),
  client_id text not null unique,
  position smallint not null check (position in (1, 2)),
  serial_number text not null,
  installed_at timestamptz not null,
  removed_at timestamptz,
  reason text not null,
  hours numeric,
  ignitions integer,
  done_by_name text not null,
  device_id text not null,
  corrects_id uuid references lamp_records (id),
  created_at timestamptz not null default now()
);

create table chat_log (
  id uuid primary key default gen_random_uuid(),
  device_id text not null,
  question text not null,
  input_type text not null check (input_type in ('text', 'voice', 'photo')),
  status text not null check (status in ('answered', 'not_found', 'unverified', 'limit_reached')),
  answer jsonb,
  chunk_ids text[] not null default '{}',
  verified boolean not null default false,
  feedback_helped boolean,
  created_at timestamptz not null default now()
);

create table usage_daily (
  device_id text not null,
  day date not null,
  count integer not null default 0 check (count >= 0),
  primary key (device_id, day)
);

-- ---------- Support tables for approved features ----------
-- Content version: devices download a new bundle only when this changes.
create table content_meta (
  id smallint primary key default 1 check (id = 1),
  version text not null,
  updated_at timestamptz not null default now()
);

-- Wrong-code lockout: 5 wrong attempts within 10 minutes locks the device for 10 minutes.
create table access_attempts (
  id bigint generated always as identity primary key,
  device_id text not null,
  ok boolean not null,
  attempted_at timestamptz not null default now()
);
create index access_attempts_device_idx on access_attempts (device_id, attempted_at desc);

-- ---------- Append-only enforcement for logs ----------
create function forbid_update_delete() returns trigger
language plpgsql as $$
begin
  raise exception 'Log tables are append-only. Add a correcting row instead.';
end;
$$;

create trigger event_log_append_only before update or delete on event_log
  for each row execute function forbid_update_delete();
create trigger maintenance_log_append_only before update or delete on maintenance_log
  for each row execute function forbid_update_delete();
create trigger lamp_records_append_only before update or delete on lamp_records
  for each row execute function forbid_update_delete();

-- ---------- Lock every table: RLS on, no policies, no grants to public roles ----------
do $$
declare t text;
begin
  foreach t in array array[
    'source_documents', 'unit_profile', 'site_values', 'fault_trees', 'fault_tree_steps', 'event_codes',
    'voltage_codes', 'procedures', 'procedure_steps', 'parts', 'maintenance_tasks', 'doc_chunks',
    'field_notes', 'event_log', 'maintenance_log', 'lamp_records', 'chat_log', 'usage_daily',
    'content_meta', 'access_attempts'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
  end loop;
end;
$$;
