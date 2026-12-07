'use client';
import { useEffect, useState } from 'react';
import { useData } from '@/components/Data';
import { PeriPagePrintButton } from '@/components/PeriPage';
import { supabaseBrowser } from '@/lib/supabase/client';
import { clock, nameOf } from '@/lib/format';

type Row = { id: string; name: string; company: string | null; event_id: string; checked_in_at: string; check_in_method: string | null; checked_in_by: string | null };
const METHOD: Record<string, string> = { camera: 'Phone camera', usb: 'USB scanner', lookup: 'Manual', 'walk-in': 'Walk-in', link: 'Scanner link' };

/** Everyone checked in during the last 12 hours, across all events, newest first, each with a Name slip button. */
export function RecentCheckins({ onOpen }: { onOpen: (id: string) => void }) {
  const { events, event, delegates } = useData();
  const [rows, setRows] = useState<Row[]>([]);
  useEffect(() => {
    const since = new Date(Date.now() - 12 * 3600e3).toISOString();
    supabaseBrowser().from('delegates').select('id,name,company,event_id,checked_in_at,check_in_method,checked_in_by')
      .gte('checked_in_at', since).order('checked_in_at', { ascending: false }).limit(15)
      .then(({ data }) => setRows((data || []) as Row[]));
  }, [delegates]);
  const tz = event?.tz || 'Asia/Kolkata';
  const evName = (id: string) => (id !== event?.id ? events.find((e) => e.id === id)?.name || '' : '');
  return (
    <>
      <h2 style={{ marginTop: 26 }}>Recent check-ins</h2>
      <p className="small" style={{ marginTop: -4 }}>From every desk and device. Tap Name slip to print from this phone.</p>
      {rows.length ? (
        <ul className="rc-list">
          {rows.map((d) => (
            <li key={d.id}>
              <button type="button" className="linkname rc-who" onClick={() => onOpen(d.id)}>
                <b>{d.name}</b>
                <span className="small">{[d.company, evName(d.event_id), clock(d.checked_in_at, tz), METHOD[d.check_in_method || ''] || d.check_in_method, d.checked_in_by ? `by ${nameOf(d.checked_in_by)}` : ''].filter(Boolean).join(' · ')}</span>
              </button>
              <PeriPagePrintButton name={d.name} company={d.company || ''} label="Name slip" />
            </li>
          ))}
        </ul>
      ) : <p className="small">No one has checked in in the last 12 hours.</p>}
    </>
  );
}
