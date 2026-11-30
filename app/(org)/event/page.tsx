'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useData } from '@/components/Data';
import { SheetCard } from '@/components/SheetCard';
import { FormCard } from '@/components/FormCard';
import { supabaseBrowser } from '@/lib/supabase/client';
import { DEFAULT_REM, DEFAULT_TPL } from '@/lib/format';
import type { EventRow } from '@/lib/types';

const TZ = ['Asia/Kolkata', 'Asia/Dubai', 'Asia/Singapore', 'Europe/London'];

export default function EventSetup() {
  const { event, setEventId, reload, toast } = useData();
  const router = useRouter();
  const [isNew, setIsNew] = useState(false);
  const blank: Partial<EventRow> = { name: '', event_date: '', start_time: '10:00', end_time: '17:00', tz: 'Asia/Kolkata', venue: '', fields: { designation: true } };
  const [f, setF] = useState<Partial<EventRow>>(blank);
  useEffect(() => {
    const n = new URLSearchParams(location.search).has('new') || !event;
    setIsNew(n);
    setF(n ? blank : { ...event!, start_time: event!.start_time.slice(0, 5), end_time: event!.end_time.slice(0, 5) });
  }, [event?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (p: Partial<EventRow>) => setF({ ...f, ...p });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const sb = supabaseBrowser();
    const row = { name: f.name, event_date: f.event_date, start_time: f.start_time, end_time: f.end_time, tz: f.tz, venue: f.venue, fields: f.fields };
    if (isNew) {
      const { data, error } = await sb.from('events').insert({ ...row, tpl: DEFAULT_TPL, rem: DEFAULT_REM }).select('id').single();
      if (error) return toast(error.message);
      await sb.from('desks').insert([{ event_id: data.id, name: 'Desk A — Self-service' }, { event_id: data.id, name: 'Desk B — Staff' }]);
      await reload(); setEventId(data.id); toast('Event created'); router.push('/invite');
    } else {
      const { error } = await sb.from('events').update(row).eq('id', event!.id);
      toast(error ? error.message : 'Event saved'); reload();
    }
  };

  return (
    <section className="band">
      <div className="row between"><h1>{isNew ? 'New event' : 'Event setup'}</h1>
        {!isNew && <button className="ghost" onClick={() => { setIsNew(true); setF(blank); }}>+ New event</button>}</div>
      <p className="sub">Shared with every organizer device.</p>
      <form className="grid2" onSubmit={submit}>
        <div>
          <label className="f"><span>Event name</span><input required value={f.name || ''} onChange={(e) => set({ name: e.target.value })} /></label>
          <label className="f"><span>Venue</span><input required value={f.venue || ''} onChange={(e) => set({ venue: e.target.value })} /></label>
          <div className="grid3">
            <label className="f"><span>Date</span><input type="date" required value={f.event_date || ''} onChange={(e) => set({ event_date: e.target.value })} /></label>
            <label className="f"><span>Starts</span><input type="time" required value={f.start_time || ''} onChange={(e) => set({ start_time: e.target.value })} /></label>
            <label className="f"><span>Ends</span><input type="time" required value={f.end_time || ''} onChange={(e) => set({ end_time: e.target.value })} /></label>
          </div>
          <label className="f"><span>Time zone</span><select value={f.tz} onChange={(e) => set({ tz: e.target.value })}>{TZ.map((z) => <option key={z}>{z}</option>)}</select></label>
        </div>
        <div>
          <h2>Registration form</h2>
          <p className="small">Always asked: full name, email, mobile, company.</p>
          {([['designation', 'Designation'], ['city', 'City'], ['diet', 'Dietary preference']] as const).map(([k, l]) => (
            <label key={k} className="chk"><input type="checkbox" checked={!!f.fields?.[k]} onChange={(e) => set({ fields: { ...f.fields, [k]: e.target.checked } })} /> {l}</label>
          ))}
          <div className="row" style={{ marginTop: 18 }}>
            <button>{isNew ? 'Create event' : 'Save event'}</button>
            {isNew && event && <button type="button" className="ghost" onClick={() => { setIsNew(false); router.replace('/event'); }}>Cancel</button>}
          </div>
        </div>
      </form>
      {!isNew && event && <><FormCard /><SheetCard /></>}
    </section>
  );
}
