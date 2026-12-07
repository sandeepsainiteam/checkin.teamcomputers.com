'use client';
import { PeriPageCard } from '@/components/PeriPage';
import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useData } from '@/components/Data';
import { CameraScanner, UsbScanner } from '@/components/Scanner';
import { ResultCard, useCheckIn, type ScanOutcome } from '@/components/checkin';
import { DelegateDetail } from '@/components/DelegateDetail';
import { WalkInDialog } from '@/components/WalkIn';
import { ScanLinkCard } from '@/components/ScanLinkCard';
import { RecentCheckins } from '@/components/RecentCheckins';
import { InChip, RegChip, WalkChip } from '@/components/ui';
import type { Delegate } from '@/lib/types';

export default function Scan() {
  const { me, event, delegates, desks } = useData();
  const { checkIn, queueBadge } = useCheckIn();
  const [mode, setMode] = useState<'camera' | 'usb'>(() => (typeof window !== 'undefined' && matchMedia('(pointer:coarse)').matches ? 'camera' : 'usb'));
  const [res, setRes] = useState<ScanOutcome | null>(null);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<Delegate | null>(null);
  const [walk, setWalk] = useState(false);
  const handled = useRef('');
  useEffect(() => {
    const code = new URLSearchParams(location.search).get('code');
    if (!code || !event || handled.current === code) return;
    handled.current = code; setMode('usb');
    checkIn(code, 'usb').then((r) => { if (r) setRes(r); });
    history.replaceState(null, '', '/scan');
  }, [event?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const approved = delegates.filter((d) => d.status === 'approved');
  const inside = approved.filter((d) => d.checked_in_at).length;
  const found = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? delegates.filter((d) => `${d.name} ${d.company}`.toLowerCase().includes(s)).slice(0, 8) : [];
  }, [q, delegates]);

  if (!event) return <section className="band"><h1>Check-in</h1><p className="card">There's no event yet. Create one first: <Link href="/event?new">New event</Link>.</p></section>;
  if (!me?.can_checkin) return <section className="band"><p className="card">Check-in is limited to the event-day organizers.</p></section>;

  const scan = async (code: string, m: 'camera' | 'usb' | 'lookup') => { const r = await checkIn(code, m); if (r) setRes(r); };

  return (
    <section className="band">
      <div className="row between" style={{ marginBottom: 12 }}>
        <div><h1>Check-in</h1><p className="small" style={{ margin: 0 }}>{inside} checked in · {approved.length - inside} yet to check in</p></div>
      </div>
      {!desks.length && <p className="card">Set up a badge printer in <Link href="/desks">Badges & Printers</Link> first.</p>}

      <div className="ci-col">
        <div className="seg" role="tablist">
          <button className={mode === 'camera' ? 'on' : ''} onClick={() => setMode('camera')}>Phone camera</button>
          <button className={mode === 'usb' ? 'on' : ''} onClick={() => setMode('usb')}>USB scanner</button>
        </div>
        <div style={{ marginTop: 12 }}>
          {mode === 'camera'
            ? <CameraScanner onCode={(c) => scan(c, 'camera')} />
            : <div className="card"><p style={{ marginTop: 0 }}>Scan the QR with the USB scanner — it types the code and presses Enter.</p><UsbScanner onCode={(c) => scan(c, 'usb')} />
                </div>}
        </div>
        <div className="sticky-result"><ResultCard r={res} onReprint={(d) => queueBadge(d, 'reprint')} /></div>

        <button type="button" className="walkin-cta" onClick={() => setWalk(true)}>
          <span className="wi-plus" aria-hidden="true">+</span>
          <span><b>Walk-in registration</b><small>Register and check in someone without a pass</small></span>
        </button>

        <h2 style={{ marginTop: 22 }}>Look up a delegate</h2>
        <input placeholder="Name or company" value={q} onChange={(e) => setQ(e.target.value)} />
        <div style={{ marginTop: 8 }}>
          {found.map((d) => (
            <div key={d.id} className="card row between" style={{ padding: 12, marginBottom: 8 }}>
              <div onClick={() => setOpen(d)} style={{ cursor: 'pointer' }}><div className="dl-co">{d.company}</div><b>{d.name}</b> <WalkChip d={d} /><div className="small">{d.designation}</div><div><RegChip d={d} /><InChip d={d} tz={event.tz} /></div></div>
              {d.status === 'approved' && !d.checked_in_at && d.qr
                ? <button onClick={() => scan(d.qr!, 'lookup')}>Check in</button>
                : <button className="ghost sm" onClick={() => setOpen(d)}>Details</button>}
            </div>
          ))}
          {q && !found.length && <p className="small">No delegate matches “{q}”.</p>}
        </div>
        <RecentCheckins onOpen={(id) => setOpen(delegates.find((x) => x.id === id) || null)} />
        <div style={{ marginTop: 22 }}><PeriPageCard /></div>
        <ScanLinkCard />
      </div>
      <DelegateDetail d={open ? delegates.find((x) => x.id === open.id) || open : null} onClose={() => setOpen(null)} />
      <WalkInDialog open={walk} onClose={() => setWalk(false)} />
    </section>
  );
}
