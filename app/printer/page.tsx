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

const CH = 'pp-station';
const doneKey = (t: string) => `pp-done-${t}`;
const wasDone = (t: string) => { try { return !!localStorage.getItem(doneKey(t)); } catch { return false; } };
const markDone = (t: string) => { try { localStorage.setItem(doneKey(t), String(Date.now())); } catch { /* private mode */ } };

/** Asks an already-connected printer tab to print the job. Resolves true when that tab took it. */
function handOff(job: Job): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof BroadcastChannel === 'undefined') return resolve(false);
    const bc = new BroadcastChannel(CH);
    const timer = setTimeout(() => { bc.close(); resolve(false); }, 700);
    bc.onmessage = (e) => {
      if (e.data?.type === 'taken' && e.data.t === job.t) { clearTimeout(timer); bc.close(); resolve(true); }
    };
    bc.postMessage({ type: 'job', job });
  });
}

export default function PrinterPage() {
  const [name, setName] = useState('Rajesh Kumar');
  const [company, setCompany] = useState('Team Computers');
  const [relay, setRelay] = useState('');
  const pending = useRef<Job | null>(null);
  const busy = useRef(new Set<string>());

  const printJob = async (job: Job) => {
    if (busy.current.has(job.t) || wasDone(job.t)) { setRelay(`Already printed: ${job.n}`); return; }
    busy.current.add(job.t);
    try {
      setName(job.n); setCompany(job.c);
      setRelay(`Printing ${job.n}…`);
      await pp.printBadge(job.n, job.c);
      markDone(job.t); pending.current = null;
      setRelay(`Printed ${job.n} · ${new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`);
    } catch (e) {
      setRelay(`Not printed: ${(e as Error).message}. Check the printer is on, then click Print badge.`);
    } finally { busy.current.delete(job.t); }
  };

  useEffect(() => {
    window.name = 'peripage-printer';
    // This tab acts as the printer station while it holds the printer: other printer tabs hand jobs to it.
    const bc = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(CH) : null;
    if (bc) bc.onmessage = (e) => {
      const job = e.data?.type === 'job' ? (e.data.job as Job) : null;
      if (!job || !pp.isConnected()) return;
      bc.postMessage({ type: 'taken', t: job.t });
      printJob(job);
    };
    // A job waiting for the printer prints as soon as it is connected.
    const off = pp.onStatus((s) => { if (s === 'ready' && pending.current) printJob(pending.current); });

    const run = async () => {
      const job = readJob();
      if (!job) { if (!pp.isConnected()) pp.reconnect(); return; }
      setName(job.n); setCompany(job.c);
      if (wasDone(job.t)) { setRelay(`Already printed: ${job.n}`); return; }
      if (!pp.isConnected()) {
        setRelay(`Sending ${job.n} to the printer…`);
        if (await handOff(job)) {
          setRelay(`Sent to the printer tab: ${job.n}. You can close this tab.`);
          setTimeout(() => { try { window.close(); } catch { /* not closable */ } }, 1200);
          return;
        }
        if (!(await pp.reconnect())) {
          pending.current = job;
          setRelay(`Badge for ${job.n} is waiting. Click Connect PeriPage and it prints straight away.`);
          return;
        }
      }
      printJob(job);
    };
    run();
    window.addEventListener('hashchange', run);
    return () => { window.removeEventListener('hashchange', run); bc?.close(); off(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
