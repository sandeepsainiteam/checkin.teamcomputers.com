-- Google Sheets live export: each event can be linked to one spreadsheet.
alter table public.events add column if not exists sheet_id        text;
alter table public.events add column if not exists sheet_synced_at timestamptz;
alter table public.events add column if not exists sheet_dirty     boolean not null default false;
alter table public.events add column if not exists sheet_error     text;
