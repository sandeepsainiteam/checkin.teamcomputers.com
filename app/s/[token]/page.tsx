'use client';
import { cleanScan } from '@/lib/format';
import { use, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supabaseBrowser } from '@/lib/supabase/client';
import { CameraScanner, scanKeys } from '@/components/Scanner';
import { Logo } from '@/components/Brand';
import { PeriPageCard, PeriPagePrintButton } from '@/components/PeriPage';

type Ev = { id: string; name: string; event_date: string; start_time: string; end_time: string; venue: string; approved: number; checked_in: number };
type P = { name: string; company: string; designation?: string; status?: string };
type Res = { kind: 'ok' | 'dup' | 'bad'; title: string; who?: P; at: number };

/** Scanner link: opens straight to the camera, no sign-in. Works only for its own event; organizers can switch it off. */
export default function ScannerLink({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const sb = supabaseBrowser();
  const [ev, setEv] = useState<Ev | null | undefined>(undefined);
  const [res, setRes] = useState<Res | null>(null);
  const codeRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    const { data } = await sb.rpc('scan_event', { p_token: token });
    setEv((data as Ev) || null);
  }, [token]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load(); const t = setInterval(load, 15000); return () => clearInterval(t); }, [load]);

  const scan = async (qr: string) => {
    const { data, error } = await sb.rpc('check_in_by_link', { p_token: token, p_qr: cleanScan(qr) });
    if (error) { setRes({ kind: 'bad', title: error.message, at: Date.now() }); return; }
    const r = data as { result: string; delegate?: P };
    if (r.result === 'checked_in') setRes({ kind: 'ok', title: 'Checked In', who: r.delegate, at: Date.now() });
    else if (r.result === 'already') setRes({ kind: 'dup', title: 'Already Checked In', who: r.delegate, at: Date.now() });
    else if (r.result === 'not_approved') setRes({ kind: 'bad', title: `Not approved (${r.delegate?.status})`, who: r.delegate, at: Date.now() });
    else setRes({ kind: 'bad', title: `QR not recognised for this event (scanner read: ${cleanScan(qr) || '—'})`, at: Date.now() });
    load();
  };
  const scanRef = useRef(scan);
  scanRef.current = scan;
  const keys = useMemo(() => scanKeys((c) => scanRef.current(c)), []);

  if (ev === undefined) return <main className="login"><div className="login-card"><p className="sub">Opening scanner…</p></div></main>;
  if (ev === null) return (
    <main className="login"><div className="login-card"><Logo height={44} /><h1 style={{ marginTop: 16 }}>Scanner link switched off</h1>
      <p className="sub">This link no longer works. Ask an organizer for a new scanner link.</p></div></main>
  );
  return (
    <main className="band" style={{ maxWidth: 560, margin: '0 auto', padding: '16px 16px 40px' }}>
      <div className="row between" style={{ alignItems: 'center', marginBottom: 10 }}>
        <Logo height={34} />
        <span className="small"><b>{ev.checked_in}</b> of {ev.approved} checked in</span>
      </div>
      <h1 style={{ margin: '6px 0 2px' }}>{ev.name}</h1>
      <p className="small" style={{ marginTop: 0 }}>Point the camera at the delegate’s QR pass.</p>
      <PeriPageCard />
      <CameraScanner onCode={scan} />
      {res && (
        <div className={`result r-${res.kind}`} aria-live="assertive" style={{ marginTop: 12 }}>
          <b>{res.title}</b>
          {res.who && <div className="rl"><div className="dl-co">{res.who.company}</div><b>{res.who.name}</b>{res.who.designation ? <div className="small">{res.who.designation}</div> : null}</div>}
          {res.who && res.kind !== 'bad' && (
            <div className="row" style={{ marginTop: 10 }}>
              <PeriPagePrintButton name={res.who!.name} company={res.who!.company} />
            </div>
          )}
        </div>
      )}
      <form onSubmit={(e) => { e.preventDefault(); const el = codeRef.current; const v = (el?.value || '').trim(); if (v) { scan(v); if (el) el.value = ''; } }} style={{ marginTop: 16 }}>
        <label className="small">Scan with the USB scanner, or type the code under the QR</label>
        <div className="row" style={{ gap: 8 }}>
          <input ref={codeRef} autoFocus autoComplete="off" placeholder="Waiting for scan…" autoCapitalize="characters" style={{ textTransform: 'uppercase' }} {...keys} />
          <button className="sm">Check in</button>
        </div>
      </form>
    </main>
  );
}
