-- Google Form registrations: each event can pull new responses from its own Form's response spreadsheet.
alter table public.events add column if not exists form_sheet_id  text;
alter table public.events add column if not exists form_tab       text;
alter table public.events add column if not exists form_map       jsonb not null default '{}';
alter table public.events add column if not exists form_synced_at timestamptz;
alter table public.events add column if not exists form_rows      integer not null default 0;
alter table public.events add column if not exists form_error     text;

-- Where a delegate came from: a personal invite, a walk-in, or a Google Form response.
alter table public.delegates drop constraint if exists delegates_source_check;
alter table public.delegates add constraint delegates_source_check check (source in ('invite','walkin','form'));

-- One delegate per Form response (timestamp + email), so re-reading the sheet never duplicates anyone.
alter table public.delegates add column if not exists source_ref text;
do $$ begin
  alter table public.delegates add constraint delegates_event_source_ref unique (event_id, source_ref);
exception when duplicate_object or duplicate_table then null; end $$;
