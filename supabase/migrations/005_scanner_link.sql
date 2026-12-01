-- Scanner link: a secret link per event that opens the camera scanner without signing in.
-- It can only check in approved delegates of that one event, and organizers can switch it off any time.
alter table public.events add column if not exists scan_token text;
create unique index if not exists events_scan_token_key on public.events(scan_token) where scan_token is not null;

-- Staff turn the link on (new secret each time) or off.
create or replace function public.set_scan_link(p_event uuid, p_on boolean)
returns text
language plpgsql security definer set search_path = public as $$
declare t text;
begin
  if not public.can_checkin() then raise exception 'Not allowed to manage scanner links'; end if;
  t := case when p_on then replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '') else null end;
  update public.events set scan_token = t where id = p_event;
  return t;
end $$;

-- What the scanner page shows: event name and counts only (no personal data).
create or replace function public.scan_event(p_token text)
returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', e.id, 'name', e.name, 'event_date', e.event_date, 'start_time', e.start_time, 'end_time', e.end_time,
    'tz', e.tz, 'venue', e.venue,
    'approved', (select count(*) from public.delegates d where d.event_id = e.id and d.status = 'approved'),
    'checked_in', (select count(*) from public.delegates d where d.event_id = e.id and d.checked_in_at is not null))
  from public.events e
  where p_token is not null and length(p_token) >= 32 and e.scan_token = p_token
$$;

-- Same single conditional update as check_in(), limited to the link's event.
create or replace function public.check_in_by_link(p_token text, p_qr text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare e public.events; d public.delegates; j public.print_jobs; desk uuid;
begin
  select * into e from public.events where p_token is not null and length(p_token) >= 32 and scan_token = p_token;
  if e.id is null then raise exception 'This scanner link is switched off. Ask an organizer for a new one.'; end if;
  select id into desk from public.desks where event_id = e.id order by created_at limit 1;

  update public.delegates set
    checked_in_at = now(), checked_in_by = 'scanner link', check_in_method = 'camera', desk_id = desk
  where event_id = e.id and upper(qr) = upper(trim(p_qr)) and status = 'approved' and checked_in_at is null
  returning * into d;

  if d.id is null then
    select * into d from public.delegates where event_id = e.id and upper(qr) = upper(trim(p_qr));
    if d.id is null then return jsonb_build_object('result', 'not_found'); end if;
    if d.status <> 'approved' then
      return jsonb_build_object('result', 'not_approved', 'delegate', jsonb_build_object('name', d.name, 'company', d.company, 'status', d.status));
    end if;
    return jsonb_build_object('result', 'already', 'delegate',
      jsonb_build_object('name', d.name, 'company', d.company, 'designation', d.designation, 'checked_in_at', d.checked_in_at));
  end if;

  insert into public.print_jobs(event_id, delegate_id, desk_id, kind, name, company, requested_by)
  values (d.event_id, d.id, desk, 'auto', d.name, d.company, 'scanner link') returning * into j;
  return jsonb_build_object('result', 'checked_in', 'delegate',
    jsonb_build_object('name', d.name, 'company', d.company, 'designation', d.designation, 'checked_in_at', d.checked_in_at));
end $$;

revoke all on function public.scan_event(text), public.check_in_by_link(text, text) from public;
grant execute on function public.scan_event(text), public.check_in_by_link(text, text) to anon, authenticated;
grant execute on function public.set_scan_link(uuid, boolean) to authenticated;
