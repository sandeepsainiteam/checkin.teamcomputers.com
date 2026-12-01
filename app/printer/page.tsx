'use client';
import { useEffect, useRef, useState } from 'react';
import { Logo } from '@/components/Brand';
import { PeriPageCard, PeriPagePrintButton } from '@/components/PeriPage';
import * as pp from '@/lib/peripage';

/**
 * Badge printer station: connect the PeriPage from this laptop and print any badge. No sign-in, no event data.
 *
 * Print relay: another app (e.g. the Claude version of Delegate Boarding, which can't reach Bluetooth) opens
 *   /printer#print=<base64url {"n":name,"c":company,"t":id}>
 * in a named tab. The badge prints straight away when the printer is already connected. Name and company travel
 * in the URL fragment, which browsers never send to the server. Each job id prints once per tab.
 */
type Job = { n: string; c: string; t: string };

function readJob(): Job | null {
  const m = location.hash.match(/print=([\w-]+)/);
  if (!m) return null;
  try {
    const b = m[1].replace(/-/g, '+').replace(/_/g, '/');
    const j = JSON.parse(decodeURIComponent(escape(atob(b + '==='.slice((b.length + 3) % 4)))));
    if (typeof j?.n !== 'string') return null;
    return { n: j.n.slice(0, 120), c: String(j.c || '').slice(0, 160), t: String(j.t || Date.now()) };
  } catch { return null; }
}

export default function PrinterPage() {
  const [name, setName] = useState('Rajesh Kumar');
  const [company, setCompany] = useState('Team Computers');
  const [relay, setRelay] = useState('');
  const done = useRef(new Set<string>());

  useEffect(() => {
    const run = async () => {
      const job = readJob();
      if (!job) return;
      setName(job.n); setCompany(job.c);
      const key = `pp-done-${job.t}`;
      if (done.current.has(job.t) || sessionStorage.getItem(key)) { setRelay(`Already printed: ${job.n}`); return; }
      done.current.add(job.t);
      if (!pp.isConnected() && !(await pp.reconnect())) {
        done.current.delete(job.t);
        setRelay(`Badge for ${job.n} is ready. Click Connect PeriPage, then Print badge.`);
        return;
      }
      try {
        setRelay(`Printing ${job.n}…`);
        await pp.printBadge(job.n, job.c);
        sessionStorage.setItem(key, '1');
        setRelay(`Printed ${job.n} · ${new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`);
      } catch (e) {
        done.current.delete(job.t);
        setRelay(`Not printed: ${(e as Error).message}. Check the printer is on, then click Print badge.`);
      }
    };
    run();
    window.addEventListener('hashchange', run);
    return () => window.removeEventListener('hashchange', run);
  }, []);

  return (
    <main className="band" style={{ maxWidth: 560, margin: '0 auto', padding: '16px 16px 40px' }}>
      <Logo height={34} />
      <h1 style={{ margin: '14px 0 4px' }}>Badge printer</h1>
      <p className="small" style={{ marginTop: 0 }}>Keep this tab open in Chrome or Edge on the laptop. Badges sent from the check-in app print here automatically.</p>
      <PeriPageCard />
      {relay && <div className="card" role="status" style={{ padding: 12, marginBottom: 12, fontWeight: 700 }}>{relay}</div>}
      <label className="f"><span>Name</span><input value={name} onChange={(e) => setName(e.target.value)} /></label>
      <label className="f"><span>Company</span><input value={company} onChange={(e) => setCompany(e.target.value)} /></label>
      <PeriPagePrintButton name={name} company={company} />
    </main>
  );
}
