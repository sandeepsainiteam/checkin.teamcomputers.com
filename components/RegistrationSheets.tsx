'use client';
import Link from 'next/link';
import { useState } from 'react';
import { useData } from './Data';
import { api, Dialog } from './ui';
import { supabaseBrowser } from '@/lib/supabase/client';
import { dayClock } from '@/lib/format';
import type { Delegate } from '@/lib/types';

/** Column headings we recognise, case-insensitive (same list as the claude.ai version). */
const COLS: Record<string, RegExp> = {
  name: /full ?name|^name$/i, company: /company|organi[sz]ation/i, designation: /designation|job title|^title$/i, email: /e-?mail/i,
  phone: /mobile|phone|contact no|^(contact |mobile |phone )?number$|whatsapp/i, city: /^city|^location$/i, linkedin: /linkedin/i,
  type: /^type$|wishlist/i, remarks: /remarks|comments/i,
};
const clean = (v: unknown) => String(v ?? '').replace(/[\t\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();
const norm = (v: unknown) => clean(v).toLowerCase().replace(/[^a-z0-9]+/g, '');

type Row = { name: string; company: string; designation: string; email: string; phone: string; extra: Record<string, string> };

/**
 * Import rules: one delegate per email per event (else name + company); while pending the latest row wins;
 * approved or rejected people are never changed; re-running the same file changes nothing.
 */
async function importRows(eventId: string, file: string, rows: Row[], existing: Delegate[]) {
  const sb = supabaseBrowser();
  const seen = new Set<string>();
  let added = 0, updated = 0, skipped = 0;
  for (const r of rows) {
    const key = r.email || `${norm(r.name)}|${norm(r.company)}`;
    if (!r.name || seen.has(key)) continue;
    seen.add(key);
    const cur = existing.find((d) => (r.email && (d.email || '').toLowerCase() === r.email) || (!r.email && `${norm(d.name)}|${norm(d.company)}` === key));
    if (!cur) {
      const { error } = await sb.from('delegates').insert({
        event_id: eventId, name: r.name, company: r.company, designation: r.designation, email: r.email, phone: r.phone,
        status: 'pending', source: 'form', source_ref: `upload:${key}`, registered_at: new Date().toISOString(), extra: { ...r.extra, sheet: file },
      });
      if (error) throw new Error(`${r.name}: ${error.message}`);
      added++;
    } else if (cur.status === 'pending' || cur.status === 'invited') {
      const ch: Record<string, unknown> = {};
      for (const k of ['name', 'company', 'designation', 'email', 'phone'] as const) if (r[k] && r[k] !== (cur[k] || '')) ch[k] = r[k];
      if (cur.status === 'invited') { ch.status = 'pending'; ch.registered_at = new Date().toISOString(); }
      if (Object.keys(ch).length) { const { error } = await sb.from('delegates').update(ch).eq('id', cur.id); if (error) throw new Error(`${r.name}: ${error.message}`); updated++; }
    } else skipped++;
  }
  return { added, updated, skipped };
}

/** Approvals: where registrations come from. Google Sheet link (synced by the server) or a one-off Excel / CSV upload. */
export function RegistrationSheets() {
  const { event, delegates, toast, reload } = useData();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<'link' | 'file'>('link');
  const [link, setLink] = useState('');
  const [file, setFile] = useState<{ name: string; rows: Row[]; cols: string[] } | null>(null);
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);
  if (!event) return null;

  const read = async (f: File) => {
    setFile(null); setInfo(`Reading ${f.name}…`);
    try {
      const X = await import('xlsx');
      const wb = X.read(await f.arrayBuffer(), { type: 'array' });
      const all = X.utils.sheet_to_json<string[]>(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: false, defval: '' }).filter((r) => r.some((c) => clean(c)));
      if (all.length < 2) return setInfo(`No rows found in ${f.name}. The first row should be the headings (Name, Company, Email…).`);
      const head = all[0].map(clean);
      const ix: Record<string, number> = {};
      for (const [k, re] of Object.entries(COLS)) ix[k] = head.findIndex((h) => re.test(h));
      if (ix.name < 0) return setInfo(`Couldn't find a Name column in ${f.name}. Columns found: ${head.filter(Boolean).slice(0, 8).join(', ')}`);
      const get = (r: string[], k: string) => (ix[k] >= 0 ? clean(r[ix[k]]) : '');
      const rows = all.slice(1).map((r) => {
        const extra: Record<string, string> = {};
        for (const k of ['city', 'linkedin', 'type', 'remarks']) { const v = get(r, k); if (v) extra[k] = v; }
        return { name: get(r, 'name'), company: get(r, 'company'), designation: get(r, 'designation'), email: get(r, 'email').toLowerCase(), phone: get(r, 'phone'), extra };
      }).filter((r) => r.name);
      setFile({ name: f.name.replace(/\.[^.]+$/, ''), rows, cols: Object.keys(COLS).filter((k) => ix[k] >= 0) });
      setInfo('');
    } catch (e) { setInfo(`Couldn't read that file (${(e as Error).message}).`); }
  };

  const doImport = async () => {
    if (!file) return;
    setBusy(true);
    try {
      const r = await importRows(event.id, file.name, file.rows, delegates);
      toast(`${file.name}: ${r.added} new, ${r.updated} updated${r.skipped ? `, ${r.skipped} already decided (unchanged)` : ''}`);
      setOpen(false); setFile(null); reload();
    } catch (e) { toast((e as Error).message); } finally { setBusy(false); }
  };

  const doLink = async () => {
    setBusy(true);
    try {
      const r = await api<{ result: { added: number } | null }>('/api/forms/link', { eventId: event.id, link });
      toast(r.result ? `Sheet linked: ${r.result.added} registration(s) imported` : 'Sheet linked. Choose which column is the name and email in Event setup.');
      setOpen(false); setLink(''); reload();
    } catch (e) { toast((e as Error).message); } finally { setBusy(false); }
  };

  return (
    <div className="card sheets-c">
      <div className="row between" style={{ alignItems: 'center' }}>
        <b>Registration sheets</b>
        <button className="ghost sm" onClick={() => { setOpen(true); setInfo(''); }}>+ Add Google Sheet / Excel</button>
      </div>
      {event.form_sheet_id ? (
        <ul className="sheet-l">
          <li><a href={`https://docs.google.com/spreadsheets/d/${event.form_sheet_id}/edit`} target="_blank" rel="noopener">Google Sheet</a>
            <span className="small"> · {event.form_error ? <span style={{ color: '#b45309' }}>{event.form_error}</span> : event.form_synced_at ? `synced ${dayClock(event.form_synced_at, event.tz)}` : 'waiting for first sync'} · <Link href="/event#form">columns</Link></span></li>
        </ul>
      ) : <p className="small" style={{ margin: '6px 0 0' }}>No sheet linked to {event.name} yet. New rows in a linked sheet appear here as pending registrations.</p>}

      <Dialog open={open} onClose={() => setOpen(false)} title="Add registrations">
        <p className="small" style={{ marginTop: 0 }}>New registrations go to <b>{event.name}</b> as pending approvals.</p>
        <div className="seg" role="tablist" style={{ display: 'flex', marginBottom: 12 }}>
          <button type="button" className={tab === 'link' ? 'on' : ''} style={{ flex: 1 }} onClick={() => setTab('link')}>Paste link</button>
          <button type="button" className={tab === 'file' ? 'on' : ''} style={{ flex: 1 }} onClick={() => setTab('file')}>Excel / CSV</button>
        </div>
        {tab === 'link' ? (
          <form onSubmit={(e) => { e.preventDefault(); doLink(); }}>
            <p className="small">Paste the Google Sheet link. Share the sheet with the app&apos;s Google account first (shown in Event setup). New rows are read every few minutes.</p>
            <label className="f"><span>Sheet link *</span><input required value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://docs.google.com/spreadsheets/d/…" autoComplete="off" /></label>
            <button type="submit" disabled={busy} style={{ width: '100%' }}>{busy ? 'Linking…' : 'Link sheet'}</button>
          </form>
        ) : (
          <div>
            <p className="small">Upload an Excel (.xlsx, .xls) or CSV file. Its rows are imported once as pending registrations; uploading the same file again adds nobody twice.</p>
            <label className="btn ghost" style={{ display: 'flex', justifyContent: 'center' }}>Choose file<input type="file" accept=".xlsx,.xls,.csv" hidden onChange={(e) => e.target.files?.[0] && read(e.target.files[0])} /></label>
            {info && <p className="small" style={{ margin: '10px 0' }}>{info}</p>}
            {file && <p className="small" style={{ margin: '10px 0' }}><b>{file.name}</b>: {file.rows.length} rows · columns found: {file.cols.join(', ')}</p>}
            <button disabled={!file || busy} style={{ width: '100%', marginTop: 8 }} onClick={doImport}>{busy ? 'Importing…' : file ? `Import ${file.rows.length} registrations` : 'Import registrations'}</button>
          </div>
        )}
      </Dialog>
    </div>
  );
}
