-- Fault-card steps can show a manual figure too (Meni, 2.12.2026). Additive only: one nullable column.
alter table public.fault_tree_steps add column figure_page integer check (figure_page is null or figure_page > 0);
