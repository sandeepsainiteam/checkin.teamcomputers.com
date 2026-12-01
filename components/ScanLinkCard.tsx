'use client';
import { useState } from 'react';
import { supabaseBrowser } from '@/lib/supabase/client';
import { useData } from './Data';

/** Organizers create, copy or switch off the event's scanner link (camera check-in without signing in). */
export function ScanLinkCard() {
  const { event, toast, reload } = useData();
  const [busy, setBusy] = useState(false);
  if (!event) return null;
  const token = (event as { scan_token?: string | null }).scan_token;
  const link = token ? `${location.origin}/s/${token}` : '';
  const set = async (on: boolean) => {
    setBusy(true);
    const { error } = await supabaseBrowser().rpc('set_scan_link', { p_event: event.id, p_on: on });
    setBusy(false);
    if (error) return toast(error.message);
    toast(on ? 'Scanner link ready' : 'Scanner link switched off'); reload();
  };
  return (
    <div className="card" style={{ marginTop: 18 }}>
      <h2 style={{ marginTop: 0 }}>Scanner link</h2>
      <p className="small">Open on any phone to scan passes straight away, without signing in. It only checks people in for this event. Anyone with the link can use it, so share it only with desk staff and switch it off after the event.</p>
      {token ? <>
        <input readOnly value={link} onFocus={(e) => e.target.select()} />
        <div className="row" style={{ gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
          <button className="sm" onClick={() => { navigator.clipboard?.writeText(link); toast('Link copied'); }}>Copy link</button>
          <a className="btn ghost sm" href={`https://wa.me/?text=${encodeURIComponent(`Check-in scanner for ${event.name}: ${link}`)}`} target="_blank" rel="noopener">Send on WhatsApp</a>
          <button className="ghost sm" disabled={busy} onClick={() => set(true)}>New link</button>
          <button className="ghost sm" disabled={busy} onClick={() => set(false)}>Switch off</button>
        </div>
      </> : <button className="sm" disabled={busy} onClick={() => set(true)}>Create scanner link</button>}
    </div>
  );
}
