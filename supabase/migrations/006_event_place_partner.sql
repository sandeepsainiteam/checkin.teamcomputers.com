-- Event venue name (e.g. "Taj MG Road, Bengaluru") and partner (e.g. "Cisco"), as in the rebuild spec.
-- `venue` keeps holding the city. Safe to re-run.
alter table public.events add column if not exists place   text not null default '';
alter table public.events add column if not exists partner text not null default '';
