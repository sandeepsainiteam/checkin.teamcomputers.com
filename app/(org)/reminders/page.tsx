'use client';
import { WaQueue } from '@/components/WaQueue';
import { useEffect, useState } from 'react';
import { useData } from '@/components/Data';
import { api } from '@/components/ui';
import { supabaseBrowser } from '@/lib/supabase/client';
import { dayClock, fill, remOf, reminderDue } from '@/lib/format';
import type { Reminder } from '@/lib/types';

const LABEL = { t2: 'Two days before', day: 'Event day' } as const;

export default function Reminders() {
  const { event, delegates, toast } = useData();
  const [r, setR] = useState<{ t2: Reminder; day: Reminder } | null>(null);
  const [busy, setBusy] = useState('');
  useEffect(() => { if (event) setR({ t2: remOf(event, 't2'), day: remOf(event, 'day') }); }, [event]);
  if (!event || !r) return null;
  const approved = delegates.filter((d) => d.status === 'approved');

  const save = async (k: 't2' | 'day') => {
    const { error } = await supabaseBrowser().from('events').update({ rem: { ...event.rem, [k]: r[k] } }).eq('id', event.id);
    if (error) throw error;
  };

  return (
    <section className="band">
      <h1>Reminders</h1>
      <p className="sub">{approved.length} approved delegates receive reminders. Pending, rejected and invited-only people are skipped.</p>
      <WaQueue kinds={['reminder_t2', 'reminder_day']} />
      <div className="grid2">
        {(['t2', 'day'] as const).map((k) => {
          const x = r[k], set = (p: Partial<Reminder>) => setR({ ...r, [k]: { ...x, ...p } });
          return (
            <div key={k} className="card">
              <div className="row between"><h2 style={{ margin: 0 }}>{LABEL[k]}</h2>
                <label className="chk"><input type="checkbox" checked={x.on} onChange={(e) => set({ on: e.target.checked })} /> Scheduled</label></div>
              <p className="small" style={{ marginTop: 6 }}>Sends {dayClock(reminderDue(event, k, x).toISOString(), event.tz)} ({event.tz}) to approved delegates only.</p>
              <div className="row">
                <label className="f" style={{ flex: '1 1 140px' }}><span>Send time</span><input type="time" value={x.time} onChange={(e) => set({ time: e.target.value })} /></label>
                <label className="chk"><input type="checkbox" checked={x.email} onChange={(e) => set({ email: e.target.checked })} /> Email</label>
                <label className="chk"><input type="checkbox" checked={x.wa} onChange={(e) => set({ wa: e.target.checked })} /> WhatsApp</label>
              </div>
              <label className="f"><span>Message</span><textarea rows={5} value={x.text} onChange={(e) => set({ text: e.target.value })} /></label>
              <p className="small">Preview: {fill(x.text, event, approved[0] || { name: 'Ritu', token: '' })}</p>
              <p className="small">Every reminder includes the QR code, date, time and venue.</p>
              <div className="row">
                <button className="ghost" onClick={() => save(k).then(() => toast('Saved'), (e) => toast(e.message))}>Save</button>
                <button disabled={!!busy} onClick={async () => {
                  setBusy(k);
                  try { await save(k); const res = await api<{ sent: number }>('/api/reminders/send', { eventId: event.id, key: k }); toast(`Reminder sent to ${res.sent} delegate(s)`); }
                  catch (e) { toast((e as Error).message); } finally { setBusy(''); }
                }}>{busy === k ? 'Sending…' : 'Send now'}</button>
                <span className="small">{x.sentAt ? `Scheduled send ran ${dayClock(x.sentAt, event.tz)} (${x.sentCount ?? 0} delegates)` : 'Scheduled send pending'}{x.manualAt ? ` · last sent manually ${dayClock(x.manualAt, event.tz)} (${x.manualCount ?? 0})` : ''}</span>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
