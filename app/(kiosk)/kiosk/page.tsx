'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { DataProvider, useData } from '@/components/Data';
import { UsbScanner } from '@/components/Scanner';
import { BrowserPrinter, useCheckIn, type ScanOutcome } from '@/components/checkin';

function Kiosk() {
  const { event, desks, deskId, setDeskId, me, loading } = useData();
  const { checkIn } = useCheckIn();
  const [r, setR] = useState<ScanOutcome | null>(null);
  useEffect(() => { if (!r) return; const t = setTimeout(() => setR(null), 7000); return () => clearTimeout(t); }, [r]);
  if (loading) return <div className="kio">Loading…</div>;
  if (!me?.can_checkin || !event) return <div className="kio"><p>Sign in as an event-day organizer to start the kiosk. <Link href="/login">Sign in</Link></p></div>;

  return (
    <div className="kio">
      <Link className="btn exit sm" href="/scan">Exit kiosk</Link>
      <div style={{ width: '100%', maxWidth: 760 }}>
        <p style={{ color: '#9aa5b1', fontWeight: 700 }}>{event.name} ·{' '}
          <select value={deskId || ''} onChange={(e) => setDeskId(e.target.value)} style={{ width: 'auto', background: 'transparent', color: '#9aa5b1', border: 0, minHeight: 0, padding: 0, fontWeight: 700 }}>
            {desks.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </p>
        <h1>Welcome. Scan your QR pass.</h1>
        <div className={`k-msg k-${r?.kind || ''}`} aria-live="assertive">
          {r?.kind === 'ok' && `Welcome, ${r.delegate?.name}! Your badge is printing.`}
          {r?.kind === 'dup' && `You’re already checked in. ${r.sub || ''}`}
          {r?.kind === 'bad' && `${r.title}. Please see the desk staff.`}
        </div>
        <UsbScanner keepFocus onCode={async (c) => { const x = await checkIn(c, 'usb'); if (x) setR(x); }} />
        <p className="small" style={{ color: '#9aa5b1' }}>Your badge prints automatically. Need help? Ask the desk staff.</p>
      </div>
    </div>
  );
}

export default function KioskPage() {
  return <DataProvider><Kiosk /><BrowserPrinter /></DataProvider>;
}
