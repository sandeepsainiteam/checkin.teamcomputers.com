import 'server-only';
import { g, parseSheetId, sheetsConfigured } from './sheets';
import { sendApprovalRequest } from './messaging';
import { supabaseAdmin } from './supabase/server';
import type { Delegate, EventRow, FormMap } from './types';

/**
 * Google Form registrations. Each event links the spreadsheet its Google Form writes responses to
 * (Form → Responses → Link to Sheets). New responses become delegates with status Pending Approval;
 * re-reading the sheet never duplicates anyone (key: timestamp + email).
 */

const GUESS: [keyof FormMap, RegExp][] = [
  ['approval', /approval by team|team computers approval|approved by team/i],
  ['timestamp', /timestamp|submitted/i],
  ['email', /e-?mail/i],
  ['phone', /phone|mobile|whats ?app|contact (no|number)/i],
  ['company', /company|organi[sz]ation|employer|firm/i],
  ['designation', /designation|job title|^title$|role|position/i],
  ['name', /full name|^name$|your name|participant name|delegate name|^name\b/i],
];

const norm = (v: unknown) => String(v ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '');
const personKey = (email: string, name: string, company: string) => (email ? email.toLowerCase() : `nc:${norm(name)}|${norm(company)}`);

export function guessMap(headers: string[]): FormMap {
  const map: FormMap = {};
  const used = new Set<string>();
  for (const [field, re] of GUESS) {
    const h = headers.find((x) => !used.has(x) && re.test(x.trim()));
    if (h) { map[field] = h; used.add(h); }
  }
  // "First name" + "Last name" forms: use first name column; last name is appended on import.
  if (!map.name) {
    const f = headers.find((x) => /first name/i.test(x));
    if (f) map.name = f;
  }
  return map;
}

async function firstTab(sheetId: string) {
  const meta = await g(`${sheetId}?fields=sheets.properties`);
  const titles: string[] = (meta.sheets || []).map((s: { properties: { title: string } }) => s.properties.title);
  return titles.find((t) => /form responses/i.test(t)) || titles[0];
}

export async function readForm(sheetId: string, tab?: string | null) {
  const t = tab || (await firstTab(sheetId));
  const q = `'${t.replace(/'/g, "''")}'`;
  const res = await g(`${sheetId}/values/${encodeURIComponent(q)}?valueRenderOption=FORMATTED_VALUE`);
  const [headers = [], ...rows]: string[][] = res.values || [];
  return { tab: t, headers: headers.map((h) => String(h).trim()), rows };
}

/** Link a Form response spreadsheet to an event and detect its columns. */
export async function linkForm(eventId: string, link: string) {
  const id = parseSheetId(link);
  if (!id) throw new Error('That doesn’t look like a Google Sheets link');
  const { tab, headers } = await readForm(id);
  if (!headers.length) throw new Error('The sheet is empty. Submit one test response to the Form first, so it has column headings.');
  const map = guessMap(headers);
  await supabaseAdmin().from('events').update({ form_sheet_id: id, form_tab: tab, form_map: map, form_error: null }).eq('id', eventId);
  return { tab, headers, map };
}

export async function importForm(eventId: string) {
  const sb = supabaseAdmin();
  const { data: e } = await sb.from('events').select('*').eq('id', eventId).single<EventRow>();
  if (!e?.form_sheet_id) return { skipped: 'No form linked' };
  if (!sheetsConfigured()) return { skipped: 'Google service account not configured' };
  try {
    const { headers, rows } = await readForm(e.form_sheet_id, e.form_tab);
    const map = { ...guessMap(headers), ...(e.form_map || {}) };
    const col = (k: keyof FormMap) => (map[k] ? headers.indexOf(map[k]!) : -1);
    const c = { ts: col('timestamp'), name: col('name'), email: col('email'), phone: col('phone'), company: col('company'), designation: col('designation') };
    if (c.name < 0) throw new Error('Choose which column holds the name.');
    const lastCol = headers.findIndex((h) => /last name|surname/i.test(h));
    const mapped = new Set(Object.values(map));

    const { data: existing } = await sb.from('delegates').select('*').eq('event_id', e.id);
    const byEmail = new Map((existing || []).filter((d) => d.email).map((d) => [String(d.email).toLowerCase(), d as Delegate & { source_ref?: string }]));
    const byNameCo = new Map((existing || []).map((d) => [personKey('', d.name, d.company), d as Delegate & { source_ref?: string }]));
    const byRef = new Map((existing || []).filter((d) => d.source_ref).map((d) => [String(d.source_ref), d as Delegate & { source_ref?: string }]));
    const created: Delegate[] = [];
    let updated = 0;

    // One entry per person: the LAST response for each email wins (a re-submission corrects earlier answers).
    const latest = new Map<string, { ref: string; fields: Record<string, unknown>; email: string }>();
    for (const r of rows) {
      const v = (i: number) => (i >= 0 ? String(r[i] ?? '').trim() : '');
      const email = v(c.email).toLowerCase();
      let name = v(c.name);
      if (lastCol >= 0 && /first name/i.test(map.name || '')) name = `${name} ${v(lastCol)}`.trim();
      if (!name && !email) continue;
      const company = v(c.company);
      const key = personKey(email, name, company);
      const ref = `form:${v(c.ts) || '-'}|${key}`.slice(0, 300);
      const extra: Record<string, string> = {};
      headers.forEach((h, i) => { if (h && !mapped.has(h) && i !== lastCol && v(i)) extra[h] = v(i).slice(0, 500); });
      latest.set(key, { ref, email, fields: {
        name: name.replace(/\s+/g, ' ').slice(0, 200), email, phone: v(c.phone).slice(0, 40), company: company.slice(0, 200),
        designation: v(c.designation).slice(0, 200), extra,
      } });
    }

    for (const { ref, email, fields } of latest.values()) {
      const prior = (email && byEmail.get(email)) || byRef.get(ref) || (!email ? byNameCo.get(personKey('', String(fields.name), String(fields.company))) : undefined);
      if (prior) {
        const same = (['name', 'email', 'phone', 'company', 'designation'] as const).every((k) => String(prior[k] ?? '') === String(fields[k] ?? ''))
          && JSON.stringify(prior.extra || {}) === JSON.stringify(fields.extra || {});
        if (prior.source_ref === ref && same) continue;                           // already up to date
        if (prior.status !== 'invited' && prior.status !== 'pending') continue;   // decided: leave untouched
        const wasInvited = prior.status === 'invited';
        const { data } = await sb.from('delegates').update({ ...fields, status: 'pending', source_ref: ref, registered_at: prior.registered_at || new Date().toISOString() })
          .eq('id', prior.id).select('*').single();
        if (wasInvited && data) created.push(data as Delegate); // newly registered: tell approvers
        else updated++;
        continue;
      }
      const { data, error } = await sb.from('delegates')
        .insert({ event_id: e.id, ...fields, status: 'pending', source: 'form', source_ref: ref, registered_at: new Date().toISOString() })
        .select('*').single();
      if (error) { if (error.code === '23505') continue; throw error; } // already imported by a parallel run
      created.push(data as Delegate);
    }

    if (created.length) {
      const { data: approvers } = await sb.from('staff').select('email').eq('can_approve', true);
      for (const d of created) await sendApprovalRequest(e, d, (approvers || []).map((a) => a.email));
    }
    await sb.from('events').update({ form_synced_at: new Date().toISOString(), form_rows: rows.length, form_error: null, ...(created.length || updated ? { sheet_dirty: true } : {}) }).eq('id', e.id);
    return { rows: rows.length, added: created.length, updated };
  } catch (err) {
    await sb.from('events').update({ form_error: (err as Error).message.slice(0, 500) }).eq('id', e.id);
    throw err;
  }
}

const colLetter = (i: number) => { let t = ''; for (i += 1; i > 0; i = Math.floor((i - 1) / 26)) t = String.fromCharCode(65 + ((i - 1) % 26)) + t; return t; };

/** Write Yes / No into the linked sheet's "Approval by Team Computers" column for this delegate's row. Never throws. */
export async function writeDecision(eventId: string, d: Delegate, approved: boolean) {
  if (d.source !== 'form' || !sheetsConfigured()) return;
  const sb = supabaseAdmin();
  const { data: e } = await sb.from('events').select('*').eq('id', eventId).single<EventRow>();
  if (!e?.form_sheet_id) return;
  try {
    const { tab, headers, rows } = await readForm(e.form_sheet_id, e.form_tab);
    const map = { ...guessMap(headers), ...(e.form_map || {}) };
    const at = (k: keyof FormMap) => (map[k] ? headers.indexOf(map[k]!) : -1);
    const ac = at('approval');
    if (ac < 0) return; // this sheet has no approval column
    const [ni, ei, ci] = [at('name'), at('email'), at('company')];
    const want = personKey(d.email || '', d.name, d.company);
    let idx = -1;
    rows.forEach((r, i) => { if (personKey(ei >= 0 ? String(r[ei] ?? '').trim() : '', String(r[ni] ?? ''), ci >= 0 ? String(r[ci] ?? '') : '') === want) idx = i; });
    if (idx < 0) return;
    const range = `'${tab.replace(/'/g, "''")}'!${colLetter(ac)}${idx + 2}`;
    await g(`${e.form_sheet_id}/values/${encodeURIComponent(range)}?valueInputOption=USER_ENTERED`, {
      method: 'PUT', body: JSON.stringify({ range, values: [[approved ? 'Yes' : 'No']] }),
    });
  } catch (err) {
    await sb.from('events').update({ form_error: `Couldn't write the decision for ${d.name}: ${(err as Error).message}`.slice(0, 500) }).eq('id', eventId);
  }
}
