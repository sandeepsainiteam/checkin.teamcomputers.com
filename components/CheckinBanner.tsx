'use client';
import { useEffect, useRef, useState } from 'react';
import { useData } from './Data';
import { PeriPagePrintButton } from './PeriPage';
import type { Delegate } from '@/lib/types';

/** When someone is checked in on ANOTHER device, every other open copy shows "<Name> checked in" with a Name slip button. */
export function CheckinBanner() {
  const { me, delegates, event } = useData();
  const seen = useRef<Map<string, string> | null>(null);
  const evId = useRef<string | undefined>(undefined);
  const [d, setD] = useState<Delegate | null>(null);
  useEffect(() => {
    if (evId.current !== event?.id || !seen.current) {
      evId.current = event?.id;
      seen.current = new Map(delegates.filter((x) => x.checked_in_at).map((x) => [x.id, x.checked_in_at!]));
      return;
    }
    const fresh = delegates.filter((x) => x.checked_in_at && seen.current!.get(x.id) !== x.checked_in_at && Date.now() - new Date(x.checked_in_at).getTime() < 10 * 60e3);
    delegates.forEach((x) => { if (x.checked_in_at) seen.current!.set(x.id, x.checked_in_at); });
    const other = fresh.filter((x) => (x.checked_in_by || '').toLowerCase() !== (me?.email || '').toLowerCase());
    if (other.length) setD(other.sort((a, b) => b.checked_in_at!.localeCompare(a.checked_in_at!))[0]);
  }, [delegates, event?.id, me?.email]);
  useEffect(() => { if (!d) return; const t = setTimeout(() => setD(null), 90e3); return () => clearTimeout(t); }, [d]);
  if (!d) return null;
  return (
    <div id="ciNote" className="on" role="status">
      <div className="cin-t"><b>{d.name} checked in</b><span>{[d.company, d.check_in_method ? `via ${d.check_in_method}` : ''].filter(Boolean).join(' · ')}</span></div>
      {me?.can_checkin && <PeriPagePrintButton name={d.name} company={d.company || ''} label="Name slip" />}
      <button className="ghost sm" aria-label="Dismiss" onClick={() => setD(null)}>✕</button>
    </div>
  );
}
