'use client';
import { useEffect, useState } from 'react';
import { useData } from './Data';
import { api } from './ui';
import { dayClock } from '@/lib/format';

export function SheetCard() {
  const { event, toast, reload } = useData();
  const [info, setInfo] = useState<{ configured: boolean; email: string } | null>(null);
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { fetch('/api/sheets/info').then((r) => r.json()).then(setInfo).catch(() => {}); }, []);
  useEffect(() => { setLink(event?.sheet_id ? `https://docs.google.com/spreadsheets/d/${event.sheet_id}/edit` : ''); }, [event?.sheet_id]);
  if (!event) return null;

  const run = async (path: string, body: object, ok: string) => {
    setBusy(true);
    try { await api(path, body); toast(ok); } catch (e) { toast((e as Error).message); } finally { setBusy(false); reload(); }
  };

  return (
    <div className="card" id="sheet" style={{ marginTop: 24 }}>
      <h2>Google Sheet</h2>
      <p className="small">The app keeps a <b>Delegates</b> tab and a <b>Summary</b> tab up to date: registrations, approvals with reasons, check-in times, walk-ins and badge status. Within seconds normally, about a minute at peak check-in.</p>
      {info && !info.configured && <p className="card" style={{ background: 'var(--bg)' }}>The Google service account isn’t set up on the server yet. See README → Google Sheets.</p>}
      {info?.configured && <>
        <ol className="small" style={{ paddingLeft: 18 }}>
          <li>Create a Google Sheet (or use an existing one).</li>
          <li>Click <b>Share</b> and add <code>{info.email}</code> as an <b>Editor</b>.</li>
          <li>Paste the sheet’s link below.</li>
        </ol>
        <label className="f"><span>Google Sheet link</span><input value={link} placeholder="https://docs.google.com/spreadsheets/d/…" onChange={(e) => setLink(e.target.value)} /></label>
        <div className="row">
          <button disabled={busy || !link.trim()} onClick={() => run('/api/sheets/link', { eventId: event.id, link }, 'Sheet linked and filled')}>{event.sheet_id ? 'Save link' : 'Link sheet'}</button>
          {event.sheet_id && <>
            <button className="ghost" disabled={busy} onClick={() => run('/api/sheets/sync', { eventId: event.id }, 'Sheet updated')}>Sync now</button>
            <a className="btn ghost" href={`https://docs.google.com/spreadsheets/d/${event.sheet_id}/edit`} target="_blank" rel="noopener">Open sheet</a>
            <button className="ghost sm" disabled={busy} onClick={() => run('/api/sheets/link', { eventId: event.id, link: '' }, 'Sheet unlinked')}>Unlink</button>
          </>}
        </div>
        {event.sheet_id && <p className="small" style={{ marginTop: 10 }}>
          <span className={`dot ${event.sheet_error ? 'off' : ''}`} />
          {event.sheet_error ? `Last sync failed: ${event.sheet_error}` : event.sheet_synced_at ? `Last synced ${dayClock(event.sheet_synced_at, event.tz)}` : 'Not synced yet'}
        </p>}
      </>}
    </div>
  );
}
