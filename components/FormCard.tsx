'use client';
import { useEffect, useState } from 'react';
import { useData } from './Data';
import { api } from './ui';
import { supabaseBrowser } from '@/lib/supabase/client';
import { dayClock } from '@/lib/format';
import type { FormMap } from '@/lib/types';

const FIELDS: [keyof FormMap, string, boolean][] = [
  ['name', 'Full name', true], ['email', 'Email', false], ['phone', 'Mobile', false],
  ['company', 'Company', false], ['designation', 'Designation', false], ['timestamp', 'Timestamp', false], ['approval', 'Approval by Team Computers (Yes / No written back)', false],
];

/** Link this event's Google Form (through its response spreadsheet) and choose which question feeds which field. */
export function FormCard() {
  const { event, toast, reload } = useData();
  const [info, setInfo] = useState<{ configured: boolean; email: string } | null>(null);
  const [link, setLink] = useState('');
  const [headers, setHeaders] = useState<string[]>([]);
  const [map, setMap] = useState<FormMap>({});
  const [busy, setBusy] = useState(false);
  useEffect(() => { fetch('/api/sheets/info').then((r) => r.json()).then(setInfo).catch(() => {}); }, []);
  useEffect(() => {
    setLink(event?.form_sheet_id ? `https://docs.google.com/spreadsheets/d/${event.form_sheet_id}/edit` : '');
    setMap(event?.form_map || {});
    setHeaders([]);
    if (event?.form_sheet_id) api<{ headers: string[] }>('/api/forms/sync', { eventId: event.id, headers: true }).then((r) => setHeaders(r.headers)).catch(() => {});
  }, [event?.id, event?.form_sheet_id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!event) return null;

  const run = async (fn: () => Promise<unknown>) => { setBusy(true); try { await fn(); } catch (e) { toast((e as Error).message); } finally { setBusy(false); reload(); } };
  const linkIt = () => run(async () => {
    const r = await api<{ headers: string[]; map: FormMap; result: { added: number } | null }>('/api/forms/link', { eventId: event.id, link });
    setHeaders(r.headers); setMap(r.map);
    toast(r.result ? `Form linked: ${r.result.added} registration(s) imported` : 'Form linked. Choose the name and email questions below.');
  });
  const saveMap = () => run(async () => {
    const { error } = await supabaseBrowser().from('events').update({ form_map: map }).eq('id', event.id);
    if (error) throw error;
    const r = await api<{ added: number }>('/api/forms/sync', { eventId: event.id });
    toast(`Columns saved: ${r.added} new registration(s) imported`);
  });
  const importNow = () => run(async () => { const r = await api<{ added: number; rows: number }>('/api/forms/sync', { eventId: event.id }); toast(`${r.added} new of ${r.rows} responses imported`); });
  const alsoExport = () => run(async () => { await api('/api/sheets/link', { eventId: event.id, link }); toast('Live Delegates and Summary tabs added to the same spreadsheet'); });

  return (
    <div className="card" id="form" style={{ marginTop: 24 }}>
      <h2>Registrations from Google Form</h2>
      <p className="small">Each event uses its own Google Form. New responses arrive here as <b>Pending Approval</b> within about a minute, and the approvers are notified. Anyone who submits twice is updated, not duplicated.</p>
      {info && !info.configured && <p className="card" style={{ background: 'var(--bg)' }}>The Google service account isn’t set up on the server yet. See README → Google Sheets.</p>}
      {info?.configured && <>
        <ol className="small" style={{ paddingLeft: 18 }}>
          <li>In the Google Form, open <b>Responses → Link to Sheets</b> and create a new spreadsheet for this event.</li>
          <li>In that spreadsheet, click <b>Share</b> and add <code>{info.email}</code> as an <b>Editor</b>.</li>
          <li>Paste the spreadsheet link below.</li>
        </ol>
        <label className="f"><span>Form response spreadsheet</span><input value={link} placeholder="https://docs.google.com/spreadsheets/d/…" onChange={(e) => setLink(e.target.value)} /></label>
        <div className="row">
          <button disabled={busy || !link.trim()} onClick={linkIt}>{event.form_sheet_id ? 'Save link' : 'Link form'}</button>
          {event.form_sheet_id && <>
            <button className="ghost" disabled={busy} onClick={importNow}>Import now</button>
            <a className="btn ghost" href={`https://docs.google.com/spreadsheets/d/${event.form_sheet_id}/edit`} target="_blank" rel="noopener">Open sheet</a>
            <button className="ghost sm" disabled={busy} onClick={() => run(async () => { await api('/api/forms/link', { eventId: event.id, link: '' }); setHeaders([]); toast('Form unlinked'); })}>Unlink</button>
          </>}
        </div>
        {event.form_sheet_id && <p className="small" style={{ marginTop: 10 }}>
          <span className={`dot ${event.form_error ? 'off' : ''}`} />
          {event.form_error ? `Last import failed: ${event.form_error}` : event.form_synced_at ? `Last checked ${dayClock(event.form_synced_at, event.tz)} · ${event.form_rows ?? 0} responses in the sheet` : 'Not imported yet'}
        </p>}
        {headers.length > 0 && (
          <div style={{ marginTop: 14 }}>
            <h3>Which question is which?</h3>
            <p className="small">Detected automatically; change any that are wrong. Other questions are kept with each delegate.</p>
            <div className="grid3">
              {FIELDS.map(([k, label, req]) => (
                <label key={k} className="f"><span>{label}{req ? ' *' : ''}</span>
                  <select value={map[k] || ''} onChange={(e) => setMap({ ...map, [k]: e.target.value || undefined })}>
                    <option value="">— Not in this form —</option>
                    {headers.map((h) => <option key={h} value={h}>{h}</option>)}
                  </select>
                </label>
              ))}
            </div>
            <div className="row">
              <button disabled={busy || !map.name || !map.email} onClick={saveMap}>Save columns</button>
              {event.sheet_id !== event.form_sheet_id && <button className="ghost" disabled={busy} onClick={alsoExport}>Also add live Delegates & Summary tabs to this spreadsheet</button>}
            </div>
          </div>
        )}
      </>}
    </div>
  );
}
