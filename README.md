# Delegate Boarding

Event check-in app for Team Computers. It's an installable app (PWA) for organizer phones, plus a laptop portal, all at one address.

**What it does:** invitations by email (Gmail) and WhatsApp → personal registration links → approval by Shubham or Sandeep → QR pass with Add to Calendar → reminders → QR check-in by phone camera or USB scanner → automatic 2 × 1.5 inch badge printing → live dashboard and walk-ins.

**Built with:** Next.js 15, Supabase (Postgres, sign-in, live updates, file storage), and Vercel (hosting and the reminder schedule). A small Node print agent runs on each check-in desk laptop.

---

## 1. Accounts you need (start today)

| Account | Why | Notes |
| --- | --- | --- |
| Supabase | Database, sign-in, live dashboard | Create a project in the **Mumbai (ap-south-1)** region |
| Vercel | Hosts the app, runs scheduled reminders | Hobby is enough: Vercel runs the jobs daily and the GitHub workflow `Scheduled jobs` calls them every 5–15 minutes (add the repository secret `CRON_SECRET`, same value as in Vercel) |
| GitHub | Holds this code | A private repo |
| Google Workspace mailbox | Invitation, confirmation and reminder emails | e.g. events@teamcomputers.com with an app password (section 5a). Mailchimp Transactional also works. |
| Meta WhatsApp Business (Cloud API), optional | Fully automatic WhatsApp | Without it, organizers send each WhatsApp from their own phone with one tap (section 5b) |
| Google Cloud (IT) | Organizers sign in with their Team Computers Google accounts | An OAuth client for Supabase's Google provider |
| Google Cloud (IT) | Live Google Sheet of delegates | A service account with the Sheets API enabled (section 8) |

## 2. Database

1. In Supabase, open **SQL Editor**. Run `supabase/migrations/001_init.sql`, then `supabase/seed_roles.sql`.
2. **Sign-in with Google:** in Google Cloud Console → APIs & Services → Credentials → **Create OAuth client ID** (Web application). Add the callback URL that Supabase shows under **Authentication → Providers → Google** as an Authorized redirect URI. Paste the client ID and secret into that Supabase page and enable it. Set the OAuth consent screen to **Internal** so only teamcomputers.com accounts can use it.
   **Sign-in by email (backup):** works straight away; Supabase's standard email contains a sign-in link. Once custom SMTP is set up (Authentication → Emails → SMTP, e.g. with Mailchimp Transactional), edit the **Magic link or OTP** template to also show the code: `Your Delegate Boarding sign-in code is {{ .Token }}`. The code is better inside the installed phone app, because email links open in the phone's browser.
3. **Authentication → URL configuration:** set the Site URL to `https://checkin.teamcomputers.com` and add `https://checkin.teamcomputers.com/auth/callback` to the redirect URLs.

**Roles** live in the `staff` table, and the database enforces them:

| Person | Approve / reject | Check-in, walk-ins, reprints |
| --- | --- | --- |
| shubham.kaparwan@teamcomputers.com | ✓ | ✓ |
| sandeep.saini@teamcomputers.com | ✓ | ✓ |
| ashish.tomar@teamcomputers.com | | ✓ |
| aryan.singh@teamcomputers.com | | ✓ |

To add or remove someone, edit `seed_roles.sql` and run it again.

## 3. Run it locally (optional)

```bash
npm install
cp .env.example .env.local   # fill in Supabase keys at minimum
npm run dev                  # http://localhost:3000
```

Until the Mailchimp and WhatsApp keys are set, messages are **logged, not sent**. Each one appears in the delegate's record, so you can test the whole flow safely.

## 4. Deploy

1. Push this folder to GitHub and import the repo in Vercel.
2. In Vercel, add every variable from `.env.example` under **Settings → Environment Variables**. Set `CRON_SECRET` to a long random string.
3. Deploy. Then add the domain `checkin.teamcomputers.com` under **Domains**; IT adds the CNAME record.
4. Scheduled reminders run from `vercel.json` every 15 minutes. Each reminder is sent once, at its scheduled time in the event's time zone.

## 5a. Email through Gmail

1. Pick the mailbox that sends, for example `events@teamcomputers.com` (a normal Google Workspace user or a shared mailbox with a licence).
2. Sign in as that mailbox, turn on **2-Step Verification**, then open **myaccount.google.com/apppasswords**, create an app password named "Delegate Boarding" and copy the 16 characters. If the page is missing, the Workspace admin must allow app passwords (Admin console → Security → Less secure apps & app passwords, or allow 2-Step Verification).
3. In Vercel add `GMAIL_USER` (the mailbox) and `GMAIL_APP_PASSWORD` (the 16 characters), then redeploy.
4. Google Workspace sends up to about 2,000 emails a day per mailbox. Replies from delegates arrive in that mailbox.

## 5a2. Invitations as a Mailchimp campaign

1. In Mailchimp: **Profile → Extras → API keys → Create a key** (it ends in `-us21` or similar). **Audience → Settings → Audience name and defaults** shows the **Audience ID**.
2. In Vercel add `MAILCHIMP_API_KEY` and `MAILCHIMP_AUDIENCE_ID`, then redeploy.
3. In the app: **Invitations → Mailchimp → Add invitees to Mailchimp.** Every invitee (not yet registered, with an email) is added or updated in the audience with their personal registration link and tagged with the event name. The merge fields REGLINK, COMPANY, EVENT, EVDATE and EVCITY are created automatically.
4. In Mailchimp, create a campaign to that tag with a button linking to `*|REGLINK|*`. Run step 3 again any time to add newcomers; it never duplicates anyone.

Only add people who have agreed to hear from Team Computers; Mailchimp marks them as subscribed.

## 5a4. Approval confirmations through Mailchimp (from events@teamcomputers.com)
1. In Vercel set `MAILCHIMP_API_KEY` and `MAILCHIMP_AUDIENCE_ID` (see 5a2). Leave `CONFIRM_VIA_MAILCHIMP` empty for now.
2. Approve one test delegate once with Mailchimp connected, or run a sync, so the merge fields `PASSURL`, `QRIMG`, `QRCODE`, `CALLINK`, `EVENT`, `EVDATE`, `EVCITY` exist in the audience.
3. In Mailchimp: **Automations → Create → Build from scratch**. Starting point **Tag added → `Confirmed`**. In the journey settings allow contacts to **re-enter** the journey. Add one action **Send email**, from `events@teamcomputers.com`, subject `Confirmed: *|EVENT|* — your QR pass`. In the body use `*|FNAME|*`, `*|EVENT|*`, `*|EVDATE|*`, `*|EVCITY|*`, the QR image `<img src="*|QRIMG|*" width="240">`, the code `*|QRCODE|*`, and links `*|PASSURL|*` and `*|CALLINK|*`. Turn the journey on.
4. In Vercel set `CONFIRM_VIA_MAILCHIMP=1` and redeploy. From then on each approval updates the contact and re-applies the `Confirmed` tag; Mailchimp sends the email. WhatsApp confirmations are unchanged. If Mailchimp refuses a contact (for example they unsubscribed earlier) the delegate's message log shows the reason.

## 5a3. Scanner link (camera check-in without signing in)

On **Scan & Check-in**, organizers can **Create scanner link** for the event. Opening it on any phone goes straight to the camera
scanner, with no sign-in. It can only check in approved delegates of that event and shows name, company and designation (never
email or phone). **New link** replaces it; **Switch off** stops it working at once. Database: `005_scanner_link.sql`.

## 5a5. PeriPage badges straight from a laptop
Pair the PeriPage in Windows (Settings → Bluetooth & devices → Add device → "PeriPage+…", not the "_BLE" entry).
Open the app in **Chrome or Edge** on that laptop. On **Scan** (or `/printer`, which needs no sign-in) click
**Connect PeriPage** and pick the printer (or its "Standard Serial over Bluetooth" COM port). Chrome remembers it.
Badges print only when someone clicks **Print badge (PeriPage)**. If prints come out half-size or garbled,
switch **Model** between A6+ (576 dots) and A6 (384 dots). Phones keep using the PeriPage app through the share sheet.

## 5b. WhatsApp without the Business API (tap-to-send)

When `WHATSAPP_TOKEN` is empty, every WhatsApp message (invitation, QR pass, reminders) waits in a **WhatsApp to send** list on Invitations, Approvals and Reminders, and on each delegate. **Send on WhatsApp** opens WhatsApp (phone app or WhatsApp Web) with the message typed in; the organizer presses send and the item is ticked off. Nothing is automated in WhatsApp itself, so the number is never at risk of a ban.

## 5c. WhatsApp Business API templates (optional, submit for Meta approval)

| Template name (env var) | Category | Body variables, in order | Header |
| --- | --- | --- | --- |
| `event_invitation` (`WA_TPL_INVITE`) | Marketing | name, event, date, venue, registration link | Image |
| `registration_confirmed` (`WA_TPL_CONFIRM`) | Utility | name, event, date & time, venue, pass link | Image (the QR code) |
| `reminder_two_days` (`WA_TPL_REMINDER_T2`) | Utility | name, event, date & time, venue, pass link | Image (the QR code) |
| `reminder_event_day` (`WA_TPL_REMINDER_DAY`) | Utility | name, event, date & time, venue, pass link | Image (the QR code) |

Example body for `registration_confirmed`:
`Hi {{1}}, your place at {{2}} is confirmed. When: {{3}}. Where: {{4}}. Show the QR code above at check-in. Your pass: {{5}}`

## 6. Install on phones and laptops

* **Android:** open the address in Chrome, sign in, then tap **Install app**.
* **iPhone:** open it in Safari, sign in, then tap Share → **Add to Home Screen**.
* **Laptop:** open it in Chrome or Edge, then click the install icon in the address bar.

It opens full-screen on the Scan screen. Allow camera access the first time.

## 7. Check-in desks and badge printing

Each desk: a laptop, a USB 2D QR scanner (it types like a keyboard), and a label printer with 2 × 1.5 inch direct-thermal labels.

**Option A, Zebra printer (recommended):**
1. In the app, go to **Badges & printers**. Set the desk to *Zebra*, enter the printer's IP address (or USB queue name), then click **Show agent key**.
2. On the desk laptop, install Node.js 18+ and copy the `print-agent` folder there. Rename `config.example.json` to `config.json` and fill it in.
3. Double-click `start-windows.bat` (Windows) or `start-mac.command` (Mac). Keep the window open.
4. Click **Test print** in the app. The agent shows as *online* and the test label prints.

**Option B, any printer through the browser:**
1. Set the desk to *This browser prints*. Make the label printer the laptop's default printer, with paper size 2 × 1.5 in.
2. Start Chrome with `--kiosk-printing` so it prints without a dialog. Open **Scan** or **Kiosk** on that laptop with the desk selected.

**How check-in and printing behave:**
* A badge prints only once per check-in. Even if two desks scan the same pass at the same moment, only one check-in succeeds.
* Scanning the same pass again shows **Already Checked In** with the original time, and nothing prints.
* If printing fails, the check-in is still saved. Staff use **Retry print** on the Scan screen or in the delegate's record; **Reprint Badge** is always available to organizers.
* Organizers scanning with a phone at the door choose which desk's printer receives the badge.

## 8. Google Sheets live export

Each event can be linked to a Google Sheet. The app keeps two tabs up to date:

* **<Event> — Delegates:** one row per person. Columns: name, company, designation, email, mobile, registration status, invited or walk-in, invited/registered times, who decided and when, rejection reason and details, QR code, checked in (yes/no), check-in time, method, desk, checked in by, badges printed, last print result.
* **<Event> — Summary:** Approved, Checked In, Yet to Check In, Pending Approval, Rejected, Invited not registered, Walk-ins, and the time of the last update.

Times are in the event's time zone. The app rewrites both tabs on every sync, so the sheet always matches the app. Use filters or extra tabs for your own notes; edits inside these two tabs are overwritten.

**One-time setup (IT or the developer):**
1. Go to Google Cloud Console → create or choose a project → **APIs & Services → Enable APIs** → enable **Google Sheets API**.
2. **IAM & Admin → Service accounts → Create**, e.g. `delegate-boarding`. Open it → **Keys → Add key → JSON** and download the file.
3. In Vercel, set `GOOGLE_SERVICE_ACCOUNT_EMAIL` to the `client_email` from the JSON and `GOOGLE_PRIVATE_KEY` to its `private_key`. Also set `SHEETS_WEBHOOK_SECRET` to a long random string. Redeploy.
4. In Supabase → SQL Editor, run `supabase/migrations/002_google_sheets.sql`.
5. In Supabase → **Database → Webhooks**, create two webhooks:
   * on table `delegates` (Insert, Update, Delete), and
   * on table `print_jobs` (Insert, Update),

   each an HTTP POST to `https://checkin.teamcomputers.com/api/sheets/webhook`, with header `x-webhook-secret: <SHEETS_WEBHOOK_SECRET>`.

**For each event (any organizer):**
1. Create a Google Sheet. Click **Share** and add the service account email as an **Editor**. The app shows this email.
2. In the app, open **Event setup → Google Sheet**, paste the sheet link and tap **Link sheet**. The tabs appear within seconds.

**How fast it updates:** normally within a few seconds of any change. During a check-in rush, updates are batched and the sheet catches up within about a minute; the `/api/cron/sheets` job runs every 5 minutes from the GitHub workflow `Scheduled jobs`. **Sync now** forces an immediate update. If a sync fails (for example, the sheet isn't shared), the reason shows on the Event setup screen and the app retries every 5 minutes.

## 9. Registrations from a Google Form (one per event)

Each event can take its registrations from its own Google Form. New responses appear in the app as **Pending Approval** within about a minute, and the approvers are emailed. The app's live **Delegates** and **Summary** tabs can be written into the same spreadsheet, so each event has one spreadsheet with everything.

**Once:** the Google service account from section 8 must exist, and you must run `supabase/migrations/003_google_form.sql` in Supabase.

**For each event:**
1. Create the Google Form, with questions for at least **Full name** and **Email**, plus Mobile, Company and Designation if wanted. Any other questions are kept with each delegate.
2. In the Form, open **Responses → Link to Sheets → Create a new spreadsheet**. Submit one test response so the sheet has its column headings.
3. Share that spreadsheet with the service account email as an **Editor**.
4. In the app, open **Event setup → Registrations from Google Form**, paste the spreadsheet link and tap **Link form**. Check that the detected columns are right, then **Save columns**.
5. Optionally, tap **Also add live Delegates & Summary tabs to this spreadsheet**.

**How it behaves:**
* **Re-submissions:** if someone submits again with the same email, their latest answers replace the earlier ones while they're still pending. After an approver has decided, later submissions are ignored.
* **Invited people:** if someone you invited fills in the Form instead of using their personal link, they're matched by email and move to Pending.
* **Checking:** the app checks each Form every minute from now until two days after the event. **Import now** checks immediately.

**Agency trackers work too.** Any Google Sheet with a header row can be linked the same way, for example an agency's registration progress tracker. If it has no email column, people are matched by name + company. If it has an **"Approval by Team Computers"** column, the app writes **Yes** or **No** into that person's row as soon as an approver decides, so the agency sees decisions live. Share the sheet with the service account as an **Editor** for this.

## 10. End-to-end test

Do this twice, once with a phone camera and once with the USB scanner:

1. Create the event. Add yourself as an invitee and send the invite.
2. Open your link. The form is pre-filled; submit it.
3. Approve it as Shubham or Sandeep. The confirmation arrives with the QR code, details and calendar links.
4. Scan the pass. The dashboard updates on another device, and **exactly one** badge prints.
5. Scan it again: you see *Already Checked In* and nothing prints.

## Project layout

```
app/(org)/        organizer screens: dashboard, scan, delegates, approvals, invitations, reminders, desks, event
app/(kiosk)/      full-screen self-service kiosk
app/r/[token]     delegate registration (personal link)
app/p/[token]     delegate QR pass
app/api/          invites, decisions, reminders (+ cron), Google Sheets sync (+ webhook, cron), print agent, QR image, .ics
lib/              formatting, messaging (Mandrill + WhatsApp), Google Sheets sync, badge layout (ZPL)
supabase/         schema, security rules, atomic check-in / decision functions, roles
print-agent/      desk printer agent (Node, no dependencies)
scripts/          badge layout test (npm run test:zpl)
```
