-- Organizers and what each can do. Re-run any time to update.
insert into public.staff (email, name, can_approve, can_checkin) values
  ('shubham.kaparwan@teamcomputers.com', 'Shubham Kaparwan', true,  true),
  ('sandeep.saini@teamcomputers.com',    'Sandeep Saini',    true,  true),
  ('ashish.tomar@teamcomputers.com',     'Ashish Tomar',     false, true),
  ('aryan.singh@teamcomputers.com',      'Aryan Singh',      false, true)
on conflict (email) do update
  set name = excluded.name, can_approve = excluded.can_approve, can_checkin = excluded.can_checkin;
