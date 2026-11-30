-- Delegate Boarding — schema, roles, security rules and atomic actions.
-- Run once in Supabase → SQL Editor (or `supabase db push`).

create extension if not exists pgcrypto;

-- ---------- Organizers ----------
create table if not exists public.staff (
  email        text primary key check (email = lower(email)),
  name         text not null,
  can_approve  boolean not null default false,
  can_checkin  boolean not null default true
);

create or replace function public.my_email() returns text
language sql stable as $$ select lower(coalesce(auth.jwt() ->> 'email', '')) $$;

create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.staff where email = public.my_email())
$$;

create or replace function public.is_approver() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.staff where email = public.my_email() and can_approve)
$$;

create or replace function public.can_checkin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.staff where email = public.my_email() and can_checkin)
$$;

-- ---------- Events ----------
create table if not exists public.events (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  event_date  date not null,
  start_time  time not null default '10:00',
  end_time    time not null default '17:00',
  tz          text not null default 'Asia/Kolkata',
  venue       text not null default '',
  fields      jsonb not null default '{"designation":true,"city":false,"diet":false}',
  tpl         jsonb not null default '{}',
  rem         jsonb not null default '{}',
  created_at  timestamptz not null default now(),
  created_by  text default public.my_email()
);

-- ---------- Check-in desks & printers ----------
create table if not exists public.desks (
  id              uuid primary key default gen_random_uuid(),
  event_id        uuid not null references public.events(id) on delete cascade,
  name            text not null,
  -- 'zebra'  : print agent sends ZPL to a Zebra printer (network or USB)
  -- 'browser': the desk's browser prints silently (Chrome --kiosk-printing)
  printer_kind    text not null default 'zebra' check (printer_kind in ('zebra','browser','none')),
  printer_name    text not null default '',
  printer_address text not null default '',      -- e.g. 192.168.1.50 or a USB queue name
  agent_seen_at   timestamptz,
  last_test_at    timestamptz,
  created_at      timestamptz not null default now()
);

-- Each desk's print-agent key lives in its own table with no client access at all;
-- only the server (service role) reads it.
create table if not exists public.desk_agents (
  desk_id    uuid primary key references public.desks(id) on delete cascade,
  agent_key  text not null unique default encode(gen_random_bytes(18), 'hex')
);
create or replace function public.make_desk_agent() returns trigger
language plpgsql security definer set search_path = public as $$
begin insert into public.desk_agents(desk_id) values (new.id) on conflict do nothing; return new; end $$;
drop trigger if exists make_desk_agent on public.desks;
create trigger make_desk_agent after insert on public.desks for each row execute function public.make_desk_agent();

-- ---------- Delegates ----------
create table if not exists public.delegates (
  id              uuid primary key default gen_random_uuid(),
  event_id        uuid not null references public.events(id) on delete cascade,
  name            text not null,
  email           text not null default '',
  phone           text not null default '',
  company         text not null default '',
  designation     text not null default '',
  extra           jsonb not null default '{}',
  status          text not null default 'invited'
                  check (status in ('invited','pending','approved','rejected')),
  source          text not null default 'invite' check (source in ('invite','walkin')),
  token           text not null unique default encode(gen_random_bytes(12), 'hex'),
  qr              text unique,
  invited_at      timestamptz,
  registered_at   timestamptz,
  decided_by      text,
  decided_at      timestamptz,
  reason          text check (reason is null or reason in
                    ('Competitor','Government Account','Not a Fit for Team Computers','Other')),
  reason_note     text,
  checked_in_at   timestamptz,
  checked_in_by   text,
  check_in_method text,
  desk_id         uuid references public.desks(id) on delete set null,
  created_at      timestamptz not null default now(),
  constraint reject_needs_reason check (status <> 'rejected' or reason is not null),
  constraint other_needs_note check (reason is distinct from 'Other' or coalesce(trim(reason_note), '') <> '')
);
create index if not exists delegates_event_idx on public.delegates(event_id);

-- ---------- Message log (email + WhatsApp) ----------
create table if not exists public.messages (
  id           uuid primary key default gen_random_uuid(),
  event_id     uuid references public.events(id) on delete cascade,
  delegate_id  uuid references public.delegates(id) on delete cascade,
  kind         text not null,          -- invitation | approval_request | confirmation | reminder_t2 | reminder_day
  channel      text not null,          -- email | whatsapp
  recipient    text not null,
  body         text not null default '',
  status       text not null,          -- sent | failed | logged (no API key configured)
  error        text,
  provider_id  text,
  created_at   timestamptz not null default now()
);
create index if not exists messages_delegate_idx on public.messages(delegate_id);

-- ---------- Badge print jobs ----------
create table if not exists public.print_jobs (
  id           uuid primary key default gen_random_uuid(),
  event_id     uuid not null references public.events(id) on delete cascade,
  delegate_id  uuid references public.delegates(id) on delete cascade,
  desk_id      uuid references public.desks(id) on delete set null,
  kind         text not null check (kind in ('auto','reprint','retry','walkin','test')),
  name         text not null,
  company      text not null,
  status       text not null default 'queued' check (status in ('queued','printing','done','failed')),
  error        text,
  requested_by text default public.my_email(),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists print_jobs_desk_idx on public.print_jobs(desk_id, status);

-- ---------- Guard: only approvers move a registration out of Pending ----------
-- Not security definer: current_user must be the caller's role. The decide() function
-- runs as the owner and has already checked the approver itself.
create or replace function public.guard_decision() returns trigger
language plpgsql set search_path = public as $$
begin
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;
  if old.status = 'pending' and new.status in ('approved','rejected') and not public.is_approver() then
    raise exception 'Only an approver can approve or reject a registration';
  end if;
  if old.status in ('approved','rejected') and new.status <> old.status and not public.is_approver() then
    raise exception 'Only an approver can change a decision';
  end if;
  return new;
end $$;
drop trigger if exists guard_decision on public.delegates;
create trigger guard_decision before update on public.delegates
  for each row execute function public.guard_decision();

-- ---------- Row level security ----------
alter table public.staff      enable row level security;
alter table public.events     enable row level security;
alter table public.desks      enable row level security;
alter table public.delegates  enable row level security;
alter table public.messages   enable row level security;
alter table public.print_jobs enable row level security;

drop policy if exists staff_read on public.staff;
create policy staff_read on public.staff for select using (public.is_staff());

drop policy if exists events_all on public.events;
create policy events_all on public.events for all using (public.is_staff()) with check (public.is_staff());

drop policy if exists desks_all on public.desks;
create policy desks_all on public.desks for all using (public.is_staff()) with check (public.is_staff());

drop policy if exists delegates_all on public.delegates;
create policy delegates_all on public.delegates for all using (public.is_staff()) with check (public.is_staff());

drop policy if exists messages_read on public.messages;
create policy messages_read on public.messages for select using (public.is_staff());

drop policy if exists jobs_all on public.print_jobs;
create policy jobs_all on public.print_jobs for all using (public.is_staff()) with check (public.is_staff());

alter table public.desk_agents enable row level security; -- no policies: browsers can never read keys

-- ---------- Atomic actions ----------
create or replace function public.new_qr() returns text language sql volatile as $$
  select 'TC-' || upper(encode(gen_random_bytes(3), 'hex')) || '-' || upper(encode(gen_random_bytes(4), 'hex'))
$$;

-- Approve or reject. The first decision wins; a second approver sees "already decided".
create or replace function public.decide(p_delegate uuid, p_approve boolean, p_reason text default null, p_note text default null)
returns public.delegates
language plpgsql security definer set search_path = public as $$
declare d public.delegates;
begin
  if not public.is_approver() then raise exception 'Only an approver can decide'; end if;
  if not p_approve and p_reason is null then raise exception 'A rejection needs a reason'; end if;
  if not p_approve and p_reason = 'Other' and coalesce(trim(p_note), '') = '' then
    raise exception 'Add details when the reason is Other';
  end if;
  update public.delegates set
    status      = case when p_approve then 'approved' else 'rejected' end,
    qr          = case when p_approve then public.new_qr() else qr end,
    reason      = case when p_approve then null else p_reason end,
    reason_note = case when p_approve then null else nullif(trim(p_note), '') end,
    decided_by  = public.my_email(),
    decided_at  = now()
  where id = p_delegate and status = 'pending'
  returning * into d;
  if d.id is null then
    select * into d from public.delegates where id = p_delegate;
    raise exception 'Already decided by % at %', d.decided_by, d.decided_at;
  end if;
  return d;
end $$;

-- Check in by QR. One conditional UPDATE: two desks scanning at once cannot both succeed,
-- so exactly one badge job is created.
create or replace function public.check_in(p_qr text, p_method text, p_desk uuid)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare d public.delegates; j public.print_jobs;
begin
  if not public.can_checkin() then raise exception 'Not allowed to check in delegates'; end if;
  update public.delegates set
    checked_in_at = now(), checked_in_by = public.my_email(),
    check_in_method = p_method, desk_id = p_desk
  where upper(qr) = upper(trim(p_qr)) and status = 'approved' and checked_in_at is null
  returning * into d;

  if d.id is null then
    select * into d from public.delegates where upper(qr) = upper(trim(p_qr));
    if d.id is null then return jsonb_build_object('result', 'not_found'); end if;
    if d.status <> 'approved' then return jsonb_build_object('result', 'not_approved', 'delegate', to_jsonb(d)); end if;
    return jsonb_build_object('result', 'already', 'delegate', to_jsonb(d));
  end if;

  insert into public.print_jobs(event_id, delegate_id, desk_id, kind, name, company)
  values (d.event_id, d.id, p_desk, 'auto', d.name, d.company) returning * into j;
  return jsonb_build_object('result', 'checked_in', 'delegate', to_jsonb(d), 'job', to_jsonb(j));
end $$;

-- Walk-in: capture, approve, check in and queue the badge in one step.
create or replace function public.walk_in(p_event uuid, p_desk uuid, p_name text, p_company text,
  p_designation text default '', p_email text default '', p_phone text default '')
returns jsonb
language plpgsql security definer set search_path = public as $$
declare d public.delegates; j public.print_jobs;
begin
  if not public.can_checkin() then raise exception 'Not allowed to register walk-ins'; end if;
  insert into public.delegates(event_id, name, company, designation, email, phone, status, source, qr,
    decided_by, decided_at, checked_in_at, checked_in_by, check_in_method, desk_id)
  values (p_event, trim(p_name), trim(p_company), coalesce(p_designation,''), coalesce(p_email,''), coalesce(p_phone,''),
    'approved', 'walkin', public.new_qr(), public.my_email(), now(), now(), public.my_email(), 'walk-in', p_desk)
  returning * into d;
  insert into public.print_jobs(event_id, delegate_id, desk_id, kind, name, company)
  values (d.event_id, d.id, p_desk, 'walkin', d.name, d.company) returning * into j;
  return jsonb_build_object('result', 'checked_in', 'delegate', to_jsonb(d), 'job', to_jsonb(j));
end $$;

-- Reprint or retry a badge for someone already checked in.
create or replace function public.queue_badge(p_delegate uuid, p_desk uuid, p_kind text)
returns public.print_jobs
language plpgsql security definer set search_path = public as $$
declare d public.delegates; j public.print_jobs;
begin
  if not public.can_checkin() then raise exception 'Not allowed to print badges'; end if;
  if p_kind not in ('reprint','retry') then raise exception 'Bad print kind'; end if;
  select * into d from public.delegates where id = p_delegate;
  if d.checked_in_at is null then raise exception 'Check the delegate in first'; end if;
  insert into public.print_jobs(event_id, delegate_id, desk_id, kind, name, company)
  values (d.event_id, d.id, p_desk, p_kind, d.name, d.company) returning * into j;
  return j;
end $$;

grant execute on function public.decide, public.check_in, public.walk_in, public.queue_badge,
  public.is_staff, public.is_approver, public.can_checkin to authenticated;

-- ---------- Live updates for dashboards ----------
do $$ begin
  begin alter publication supabase_realtime add table public.delegates;  exception when others then null; end;
  begin alter publication supabase_realtime add table public.print_jobs; exception when others then null; end;
  begin alter publication supabase_realtime add table public.events;     exception when others then null; end;
  begin alter publication supabase_realtime add table public.desks;      exception when others then null; end;
end $$;

-- ---------- Storage bucket for invitation images ----------
do $$ begin
  insert into storage.buckets (id, name, public) values ('invites', 'invites', true) on conflict do nothing;
exception when undefined_table or invalid_schema_name then null; end $$;
do $$ begin
  drop policy if exists invites_upload on storage.objects;
  create policy invites_upload on storage.objects for insert to authenticated
    with check (bucket_id = 'invites' and public.is_staff());
exception when undefined_table or invalid_schema_name then null; end $$;
