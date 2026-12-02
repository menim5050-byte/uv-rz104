-- Figures from the manual shown under procedure steps (Meni, 2.12.2026: "as many screens as possible").
-- Additive only. The images are manufacturer content: they live here and in the private content repo, never in this public repo.
-- A step points to a figure by its printed page (procedure_steps.figure_page). Locked like every other table.

create table public.figures (
  page integer primary key check (page > 0),
  mime text not null check (mime in ('image/webp', 'image/png', 'image/jpeg')),
  data_b64 text not null check (length(data_b64) between 100 and 400000),
  hash text not null check (hash ~ '^[0-9a-f]{16,64}$'),  -- devices keep a figure until its hash changes
  width integer not null check (width > 0),
  height integer not null check (height > 0),
  source_document_id text not null references public.source_documents (id),
  pages text not null,
  source_type source_type not null default 'manufacturer',
  verification_status verification_status not null default 'partially_verified',
  updated_at timestamptz not null default now()
);
alter table public.figures enable row level security;
revoke all on table public.figures from anon, authenticated;
