-- Delegate level (CXO / Head / Manager / Executive) is worked out from the designation in the app;
-- organizers can override it per delegate.
alter table public.delegates add column if not exists level_override text;
alter table public.delegates drop constraint if exists delegates_level_override_check;
alter table public.delegates add constraint delegates_level_override_check
  check (level_override is null or level_override in ('CXO','Head','Manager','Executive'));
