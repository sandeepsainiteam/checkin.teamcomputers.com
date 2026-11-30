'use client';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useData } from '@/components/Data';
import { CameraScanner, UsbScanner } from '@/components/Scanner';
import { ResultCard, useCheckIn, type ScanOutcome } from '@/components/checkin';
import { DelegateDetail } from '@/components/DelegateDetail';
import { WalkInDialog } from '@/components/WalkIn';
import { Badge, InChip, JobChip, RegChip, WalkChip } from '@/components/ui';
import type { Delegate } from '@/lib/types';

export default function Scan() {
  const { me, event, delegates, desks, deskId, setDeskId, jobs } = useData();
  const { checkIn, queueBadge } = useCheckIn();
  const [mode, setMode] = useState<'camera' | 'usb'>(() => (typeof window !== 'undefined' && matchMedia('(pointer:coarse)').matches ? 'camera' : 'usb'));
  const [res, setRes] = useState<ScanOutcome | null>(null);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<Delegate | null>(null);
  const [walk, setWalk] = useState(false);

  const desk = desks.find((d) => d.id === deskId);
  const approved = delegates.filter((d) => d.status === 'approved');
  const inside = approved.filter((d) => d.checked_in_at).length;
  const found = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? delegates.filter((d) => `${d.name} ${d.company}`.toLowerCase().includes(s)).slice(0, 8) : [];
  }, [q, delegates]);
  const lastJob = res?.delegate ? jobs.find((j) => j.delegate_id === res.delegate!.id) : jobs.find((j) => j.desk_id === deskId);

  if (!event) return null;
  if (!me?.can_checkin) return <section className="band"><p className="card">Check-in is limited to the event-day organizers.</p></section>;

  const scan = async (code: string, m: 'camera' | 'usb' | 'lookup') => { const r = await checkIn(code, m); if (r) setRes(r); };

  return (
    <section className="band">
      <div className="row between" style={{ marginBottom: 12 }}>
        <div><h1>Check-in</h1><p className="small" style={{ margin: 0 }}>{inside} checked in · {approved.length - inside} yet to check in</p></div>
        <label className="f" style={{ margin: 0, minWidth: 200 }}><span>Badges print at</span>
          <select value={deskId || ''} onChange={(e) => setDeskId(e.target.value)}>
            {desks.length ? desks.map((d) => <option key={d.id} value={d.id}>{d.name}</option>) : <option value="">No desks — add one</option>}
          </select>
        </label>
      </div>
      {!desks.length && <p className="card">Add a check-in desk and printer in <Link href="/desks">Badges & printers</Link> first.</p>}

      <div className="grid2">
        <div>
          <div className="seg" role="tablist">
            <button className={mode === 'camera' ? 'on' : ''} onClick={() => setMode('camera')}>Phone camera</button>
            <button className={mode === 'usb' ? 'on' : ''} onClick={() => setMode('usb')}>USB scanner</button>
          </div>
          <div style={{ marginTop: 12 }}>
            {mode === 'camera'
              ? <CameraScanner onCode={(c) => scan(c, 'camera')} />
              : <div className="card"><p style={{ marginTop: 0 }}>Scan the QR with the USB scanner — it types the code and presses Enter.</p><UsbScanner onCode={(c) => scan(c, 'usb')} />
                  <div className="row" style={{ marginTop: 10 }}><Link className="btn ghost sm" href="/kiosk">Open self-service kiosk</Link></div></div>}
          </div>
          <div className="sticky-result"><ResultCard r={res} onReprint={(d) => queueBadge(d, 'reprint')} /></div>

          <h2 style={{ marginTop: 22 }}>Look up a delegate</h2>
          <input placeholder="Name or company" value={q} onChange={(e) => setQ(e.target.value)} />
          <div style={{ marginTop: 8 }}>
            {found.map((d) => (
              <div key={d.id} className="card row between" style={{ padding: 12, marginBottom: 8 }}>
                <div onClick={() => setOpen(d)} style={{ cursor: 'pointer' }}><b>{d.name}</b> <WalkChip d={d} /><div className="small">{d.company}</div><div><RegChip d={d} /><InChip d={d} tz={event.tz} /></div></div>
                {d.status === 'approved' && !d.checked_in_at && d.qr
                  ? <button onClick={() => scan(d.qr!, 'lookup')}>Check in</button>
                  : <button className="ghost sm" onClick={() => setOpen(d)}>Details</button>}
              </div>
            ))}
            {q && !found.length && <p className="small">No delegate matches “{q}”.</p>}
          </div>
          <button className="ghost" style={{ marginTop: 10 }} onClick={() => setWalk(true)}>+ Walk-in registration</button>
        </div>

        <div>
          <h2>Printer at this desk</h2>
          <div className="printer">
            <div className="small" style={{ justifySelf: 'start', color: '#cfd6dd' }}>
              <span className={`dot ${desk?.printer_kind === 'none' ? 'off' : ''}`} />{desk ? `${desk.name} · ${desk.printer_name || desk.printer_kind}` : 'No desk selected'}
            </div>
            <div className="slot" />
            {lastJob ? <>
              {lastJob.status === 'failed'
                ? <div style={{ textAlign: 'center', padding: '24px 0' }}><b style={{ color: '#ff7a66' }}>Print failed</b><div className="small" style={{ color: '#cfd6dd' }}>{lastJob.error} — {lastJob.name}</div>
                    {res?.delegate && <button style={{ marginTop: 10 }} onClick={() => queueBadge(res.delegate!, 'retry')}>Retry print</button>}</div>
                : <Badge name={lastJob.name} company={lastJob.company} />}
              <JobChip j={lastJob} />
            </> : <div className="small" style={{ color: '#aab3bc', padding: '36px 0' }}>Badges appear here as they print.</div>}
          </div>
        </div>
      </div>
      <DelegateDetail d={open ? delegates.find((x) => x.id === open.id) || open : null} onClose={() => setOpen(null)} />
      <WalkInDialog open={walk} onClose={() => setWalk(false)} />
    </section>
  );
}
