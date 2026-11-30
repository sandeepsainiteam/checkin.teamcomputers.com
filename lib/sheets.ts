import 'server-only';
import crypto from 'node:crypto';
import { supabaseAdmin } from './supabase/server';
import { STATUS_LABEL, type Delegate, type Desk, type EventRow, type PrintJob } from './types';
import { levelOf } from './level';

/**
 * Keeps a Google Sheet in step with an event's delegates.
 * Auth: a Google Cloud service account (no user sign-in). Share the spreadsheet with the
 * service account's email as an Editor. Each sync rewrites two tabs in full, so the sheet
 * always matches the app even if someone edits or sorts it by hand.
 */

const SA_EMAIL = () => process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL || '';
const SA_KEY = () => (process.env.GOOGLE_PRIVATE_KEY || '').replace(/\\n/g, '\n');
const API = 'https://sheets.googleapis.com/v4/spreadsheets';

export const sheetsConfigured = () => !!(SA_EMAIL() && SA_KEY());
export const serviceAccountEmail = SA_EMAIL;

/** Accepts a full Google Sheets link or a bare spreadsheet ID. */
export function parseSheetId(input: string) {
  const m = input.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]{20,})/);
  if (m) return m[1];
  return /^[a-zA-Z0-9-_]{20,}$/.test(input.trim()) ? input.trim() : null;
}

let cached: { token: string; exp: number } | null = null;
async function accessToken() {
  if (cached && cached.exp > Date.now() + 60_000) return cached.token;
  const now = Math.floor(Date.now() / 1000);
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const unsigned = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({
    iss: SA_EMAIL(), scope: 'https://www.googleapis.com/auth/spreadsheets', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600,
  })}`;
  const sig = crypto.createSign('RSA-SHA256').update(unsigned).sign(SA_KEY()).toString('base64url');
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${unsigned}.${sig}` }),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(`Google sign-in failed: ${body.error_description || body.error || res.status}`);
  cached = { token: body.access_token, exp: Date.now() + body.expires_in * 1000 };
  return cached.token;
}

export async function g(path: string, init: RequestInit = {}) {
  const res = await fetch(`${API}/${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${await accessToken()}`, 'Content-Type': 'application/json', ...(init.headers || {}) },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = body?.error?.message || `HTTP ${res.status}`;
    if (res.status === 403 || res.status === 404) throw new Error(`Can't open the sheet. Share it with ${SA_EMAIL()} as an Editor. (${msg})`);
    throw new Error(`Google Sheets: ${msg}`);
  }
  return body;
}

/** Spreadsheet date-time in the event's time zone, which Sheets reads as a real date. */
function when(ts: string | null, tz: string) {
  if (!ts) return '';
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date(ts));
  const v = (t: string) => p.find((x) => x.type === t)?.value;
  return `${v('year')}-${v('month')}-${v('day')} ${v('hour')}:${v('minute')}`;
}

const METHOD: Record<string, string> = { camera: 'Phone camera', usb: 'USB scanner', lookup: 'Manual lookup', 'walk-in': 'Walk-in desk' };
const HEADER = ['Name', 'Company', 'Designation', 'Level', 'Email', 'Mobile', 'Registration status', 'Source', 'Invited at', 'Registered at',
  'Decision by', 'Decision at', 'Rejection reason', 'Reason details', 'QR code', 'Checked in', 'Checked in at', 'Check-in method',
  'Checked in by', 'Badges printed', 'Last print'];

// A leading = + - @ would make Sheets treat a delegate's text as a formula.
const safe = (s: string | null | undefined) => (s && /^[=+\-@]/.test(s) ? `'${s}` : s || '');

export function buildRows(e: EventRow, dels: Delegate[], desks: Desk[], jobs: PrintJob[]) {
  const sorted = [...dels].sort((a, b) => a.name.localeCompare(b.name));
  const rows = sorted.map((d) => {
    const mine = jobs.filter((j) => j.delegate_id === d.id);
    const last = mine.sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
    return [
      safe(d.name), safe(d.company), safe(d.designation), levelOf(d), safe(d.email), safe(d.phone), STATUS_LABEL[d.status], d.source === 'walkin' ? 'Walk-in' : d.source === 'form' ? 'Google Form' : 'Invited',
      when(d.invited_at, e.tz), when(d.registered_at, e.tz), d.decided_by || '', when(d.decided_at, e.tz), d.reason || '', safe(d.reason_note),
      d.qr || '', d.checked_in_at ? 'Yes' : d.status === 'approved' ? 'No' : '', when(d.checked_in_at, e.tz), METHOD[d.check_in_method || ''] || d.check_in_method || '',
      d.checked_in_by || '', mine.filter((j) => j.status === 'done').length,
      last ? ({ done: 'Printed', failed: `Failed: ${last.error || ''}`, queued: 'Queued', printing: 'Printing' } as const)[last.status] : '',
    ];
  });
  const approved = dels.filter((d) => d.status === 'approved');
  const inside = approved.filter((d) => d.checked_in_at).length;
  const summary = [
    ['Event', e.name], ['Date', e.event_date], ['Venue', e.venue],
    ['Approved', approved.length], ['Checked In', inside], ['Yet to Check In', approved.length - inside],
    ['Pending Approval', dels.filter((d) => d.status === 'pending').length], ['Rejected', dels.filter((d) => d.status === 'rejected').length],
    ['Invited, not registered', dels.filter((d) => d.status === 'invited').length], ['Walk-ins', dels.filter((d) => d.source === 'walkin').length],
    ...(['CXO', 'Head', 'Manager', 'Executive'] as const).map((l) => [`Approved — ${l}`, approved.filter((d) => levelOf(d) === l).length]),
    ['Last updated', when(new Date().toISOString(), e.tz) + ` (${e.tz})`],
  ];
  return { header: HEADER, rows, summary };
}

async function ensureTabs(sheetId: string, names: string[]) {
  const meta = await g(`${sheetId}?fields=sheets.properties`);
  const have = new Map<string, number>((meta.sheets || []).map((s: { properties: { title: string; sheetId: number } }) => [s.properties.title, s.properties.sheetId]));
  const missing = names.filter((n) => !have.has(n));
  if (missing.length) {
    const r = await g(`${sheetId}:batchUpdate`, { method: 'POST', body: JSON.stringify({ requests: missing.map((title) => ({ addSheet: { properties: { title, gridProperties: { frozenRowCount: 1 } } } })) }) });
    r.replies.forEach((x: { addSheet: { properties: { title: string; sheetId: number } } }) => have.set(x.addSheet.properties.title, x.addSheet.properties.sheetId));
    // Shaded bold header on new tabs; date-time columns (I, J, L, Q) on the Delegates tab.
    const dateCol = (id: number, c: number) => ({ repeatCell: { range: { sheetId: id, startRowIndex: 1, startColumnIndex: c, endColumnIndex: c + 1 },
      cell: { userEnteredFormat: { numberFormat: { type: 'DATE_TIME', pattern: 'yyyy-mm-dd hh:mm' } } }, fields: 'userEnteredFormat.numberFormat' } });
    await g(`${sheetId}:batchUpdate`, { method: 'POST', body: JSON.stringify({ requests: missing.flatMap((t) => [
      { repeatCell: { range: { sheetId: have.get(t), startRowIndex: 0, endRowIndex: 1 },
        cell: { userEnteredFormat: { textFormat: { bold: true }, backgroundColorStyle: { rgbColor: { red: 0.95, green: 0.95, blue: 0.95 } } } },
        fields: 'userEnteredFormat.textFormat.bold,userEnteredFormat.backgroundColorStyle' } },
      ...(t === names[0] ? [8, 9, 11, 16].map((c) => dateCol(have.get(t)!, c)) : []),
    ]) }) });
  }
}

/** Tab names are prefixed with the event so several events can share one spreadsheet. */
export function tabNames(e: EventRow) {
  const base = e.name.replace(/[\[\]*?:\/\\']/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 70);
  return { list: `${base} — Delegates`, summary: `${base} — Summary` };
}

export async function syncEventToSheet(eventId: string) {
  const sb = supabaseAdmin();
  const { data: e } = await sb.from('events').select('*').eq('id', eventId).single<EventRow & { sheet_id: string | null }>();
  if (!e?.sheet_id) return { skipped: 'No sheet linked' };
  if (!sheetsConfigured()) {
    await sb.from('events').update({ sheet_error: 'Google service account not configured on the server' }).eq('id', e.id);
    return { skipped: 'Not configured' };
  }
  // Clear the dirty flag first: any change landing during the sync marks it dirty again.
  await sb.from('events').update({ sheet_dirty: false }).eq('id', e.id);
  try {
    const [d, k, j] = await Promise.all([
      sb.from('delegates').select('*').eq('event_id', e.id),
      sb.from('desks').select('*').eq('event_id', e.id),
      sb.from('print_jobs').select('*').eq('event_id', e.id),
    ]);
    const { header, rows, summary } = buildRows(e, (d.data || []) as Delegate[], (k.data || []) as Desk[], (j.data || []) as PrintJob[]);
    const t = tabNames(e);
    await ensureTabs(e.sheet_id, [t.list, t.summary]);
    const q = (s: string) => `'${s.replace(/'/g, "''")}'`;
    await g(`${e.sheet_id}/values:batchClear`, { method: 'POST', body: JSON.stringify({ ranges: [q(t.list), q(t.summary)] }) });
    await g(`${e.sheet_id}/values:batchUpdate`, { method: 'POST', body: JSON.stringify({
      valueInputOption: 'USER_ENTERED',
      data: [{ range: `${q(t.list)}!A1`, values: [header, ...rows] }, { range: `${q(t.summary)}!A1`, values: summary }],
    }) });
    await sb.from('events').update({ sheet_synced_at: new Date().toISOString(), sheet_error: null }).eq('id', e.id);
    return { rows: rows.length };
  } catch (err) {
    await sb.from('events').update({ sheet_error: (err as Error).message.slice(0, 500), sheet_dirty: true }).eq('id', e.id);
    throw err;
  }
}

/**
 * Sync soon after a change without hammering Google during a check-in rush:
 * sync now if the last sync was more than 10 s ago, otherwise mark dirty for the
 * once-a-minute sweep.
 */
export async function syncSoon(eventId: string) {
  const sb = supabaseAdmin();
  const { data: e } = await sb.from('events').select('id,sheet_id,sheet_synced_at').eq('id', eventId).maybeSingle();
  if (!e?.sheet_id) return { skipped: 'No sheet linked' };
  const recent = e.sheet_synced_at && Date.now() - new Date(e.sheet_synced_at).getTime() < 10_000;
  if (recent) {
    await sb.from('events').update({ sheet_dirty: true }).eq('id', e.id);
    return { deferred: true };
  }
  return syncEventToSheet(e.id);
}
