'use client';
import { useState } from 'react';
import { useData } from './Data';
import { api } from './ui';

/** Puts the event's invitees into the Mailchimp audience (tagged with the event) so one campaign can invite them all. */
export function MailchimpCard({ waiting }: { waiting: number }) {
  const { event, toast, reload } = useData();
  const [busy, setBusy] = useState(false);
  const [last, setLast] = useState<{ tag: string; synced: number; failed: number } | null>(null);
  if (!event) return null;
  const tag = event.name.slice(0, 90);
  const sync = async () => {
    setBusy(true);
    try {
      const r = await api<{ tag: string; synced: number; failed: number }>('/api/mailchimp/sync', { eventId: event.id });
      setLast(r); toast(`${r.synced} invitee(s) in Mailchimp${r.failed ? `, ${r.failed} failed` : ''}`); reload();
    } catch (e) { toast((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <div className="card mc-card">
      <h2 style={{ margin: 0 }}>Mailchimp</h2>
      <p className="small" style={{ margin: '4px 0 0' }}>Send this invitation as a Mailchimp campaign. Each invitee gets their own registration link.</p>
      <ol className="small mc-steps">
        <li><b>Add invitees to Mailchimp</b> ({waiting} with email, not yet registered). They go into your audience with the tag <b>{tag}</b>.</li>
        <li>In Mailchimp, create an email campaign to the tag <b>{tag}</b>. Use <code>*|FNAME|*</code> for the name and a button linking to <code>*|REGLINK|*</code>. Also available: <code>*|COMPANY|* *|EVENT|* *|EVDATE|* *|EVCITY|*</code>.</li>
        <li>Send or schedule it. Registrations come back into this app automatically.</li>
      </ol>
      <button className="sm" disabled={busy || !waiting} onClick={sync}>{busy ? 'Adding…' : 'Add invitees to Mailchimp'}</button>
      {last && <span className="small" style={{ marginLeft: 10 }}>Last run: {last.synced} added{last.failed ? `, ${last.failed} failed (see each delegate)` : ''}</span>}
    </div>
  );
}
