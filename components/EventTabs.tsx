'use client';
import { useEffect, useState } from 'react';
import { useData } from '@/components/Data';
import { supabaseBrowser } from '@/lib/supabase/client';

type Kind = 'pending' | 'invited' | 'approved';
const WORD: Record<Kind, string> = { pending: 'pending', invited: 'invited', approved: 'approved' };

/** Event cards above a screen, like the claude.ai version: today first, then upcoming events by date, with a count per event. */
export function EventTabs({ kind }: { kind: Kind }) {
  const { events, event, setEventId, delegates } = useData();
  const [counts, setCounts] = useState<Record<string, number>>({});
  useEffect(() => {
    supabaseBrowser().from('delegates').select('event_id,status').eq('status', kind).then(({ data }) => {
      const c: Record<string, number> = {};
      (data || []).forEach((d: { event_id: string }) => { c[d.event_id] = (c[d.event_id] || 0) + 1; });
      setCounts(c);
    });
  }, [kind, events.length, delegates]);

  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  let list = events.filter((e) => e.event_date >= today).sort((a, b) => (a.event_date + a.start_time).localeCompare(b.event_date + b.start_time));
  if (event && !list.some((e) => e.id === event.id)) list = [event, ...list];
  if (list.length < 2) return null;
  const label = (d: string) => d === today ? 'Today' : new Date(`${d}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });

  return (
    <div className="evtabs" role="tablist" aria-label="Event">
      {list.map((e) => {
        const n = counts[e.id] || 0, on = e.id === event?.id;
        return (
          <button key={e.id} role="tab" aria-selected={on} className={`evtab ${on ? 'on' : ''}`} onClick={() => setEventId(e.id)}>
            <small>{label(e.event_date)}</small><b>{e.name}</b>{n ? <i>{n} {WORD[kind]}</i> : <em>No {WORD[kind]}</em>}
          </button>
        );
      })}
    </div>
  );
}
