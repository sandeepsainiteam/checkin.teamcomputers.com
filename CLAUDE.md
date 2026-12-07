# Delegate Boarding — notes for Claude

Event check-in app for Team Computers: invitations (Mailchimp + WhatsApp Business) → personal registration link →
approval → QR pass → reminders → QR check-in (phone camera or USB scanner) → automatic 2×1.5" badge → live dashboard,
walk-ins, Google Sheet export. Installable web app (PWA) for organizer phones + laptop portal + self-service kiosk.

## Stack
Next.js 15 (App Router) · Supabase in Tokyo, ap-northeast-1 (Postgres, auth via Google + emailed 6-digit code, realtime, storage) · Vercel (hosting, functions pinned to hnd1 next to the database; frequent jobs via the GitHub workflow `Scheduled jobs`) ·
Node print agent on desk laptops (`print-agent/`) sending ZPL to Zebra printers.

## Rules that must not break
- Approvers are only shubham.kaparwan@ and sandeep.saini@teamcomputers.com; check-in staff are those two plus
  ashish.tomar@ and aryan.singh@. Roles live in `public.staff` and are enforced in the database (RLS, `guard_decision`
  trigger, `decide()` / `check_in()` / `walk_in()` / `queue_badge()` functions). Never move these checks client-side only.
- One decision per registration; rejection needs a reason (Competitor, Government Account, Not a Fit for Team Computers,
  Other + details). Keep `REJECT_REASONS` in `lib/types.ts` and the SQL check constraint in sync.
- Check-in is a single conditional UPDATE in `check_in()` so exactly one badge job is created, even with two desks.
- Badge: 2" × 1.5", name larger bold on top, company smaller bold below, centred, never clipped. Same rules in
  `components/ui.tsx` (`Badge`, screen/browser print) and `lib/zpl.ts` (Zebra). Run `npm run test:zpl` after edits.
- Messages are logged (not sent) when provider keys are missing — keep that fallback.
- Google Form import (`lib/forms.ts`): one delegate per email per event, latest response wins while pending,
  decided delegates are never changed; re-running an import must change nothing (`source_ref`). Sheets without an email column match by name + company;
  after a decision `writeDecision()` writes Yes / No to the sheet's approval column when there is one.
- Mobile first: phones get the bottom tab bar (`.nav-bottom`), laptops the top tabs. Check new screens at 390px wide.

## Making changes
- Work on a branch (`change/<short-name>`), never directly on `main`. `main` = production (Vercel deploys it).
  Each branch gets a Vercel preview link for the user to test before merging.
- Database changes: add a NEW numbered file in `supabase/migrations/` (e.g. `003_tshirt_size.sql`), written to be safe
  to re-run (`if not exists`, `create or replace`). Never edit an applied migration. Tell the user to run it in Supabase
  before merging the code that needs it.
- Before pushing: `npm run typecheck`, `npm run test:zpl`, `npm run build` (with placeholder env vars, see CI).
- Update README.md when setup steps change.
