'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useData } from '@/components/Data';
import { DelegateDetail } from '@/components/DelegateDetail';
import { Empty } from '@/components/ui';
import { clock, eventWhen, longDate, placeOf } from '@/lib/format';
import { LEVELS, levelOf } from '@/lib/level';

const SEG = [
  { k: 'in', l: 'Checked in', g: 'gIn', c: 'linear-gradient(135deg,#5ef2d6,#14b8c4)' },
  { k: 'yet', l: 'Yet to check in', g: 'gYet', c: 'linear-gradient(135deg,#ff5c9a,#e0337a)' },
] as const;
const C = 2 * Math.PI * 84;
const SLOT = 30 * 60e3;

const initials = (n: string) => String(n || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
const hue = (n: string) => { let h = 0; for (const c of String(n)) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
const reduced = () => typeof window !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Counts up to the new value, like the claude.ai version. */
function Count({ v }: { v: number }) {
  const [shown, setShown] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    const start = from.current; from.current = v;
    if (reduced() || start === v) { setShown(v); return; }
    const t0 = performance.now(); let raf = 0;
    const step = (t: number) => { const k = Math.min(1, (t - t0) / 900), e = 1 - Math.pow(1 - k, 3); setShown(Math.round(start + (v - start) * e)); if (k < 1) raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step); return () => cancelAnimationFrame(raf);
  }, [v]);
  return <>{shown}</>;
}

export default function Dashboard() {
  const { event, delegates } = useData();
  const router = useRouter();
  const [lvl, setLvl] = useState<string>('All');
  const [ready, setReady] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const seen = useRef<Set<string> | null>(null);
  useEffect(() => { const t = requestAnimationFrame(() => requestAnimationFrame(() => setReady(true))); return () => cancelAnimationFrame(t); }, []);

  if (!event) return <section className="band"><Empty><h1>No events yet</h1><p>Create your first event to get started.</p><Link className="btn" href="/event?new=1">Create event</Link></Empty></section>;

  const all = delegates;
  const a = lvl === 'All' ? all : all.filter((d) => levelOf(d) === lvl);
  const ap = a.filter((d) => d.status === 'approved');
  const ci = ap.filter((d) => d.checked_in_at);
  const n = { in: ci.length, yet: ap.length - ci.length };
  const tot = n.in + n.yet;
  let off = 0;
  const arcs = SEG.map((s) => {
    const len = tot ? (n[s.k] / tot) * C : 0, gap = len > 6 ? 3 : 0, L = ready ? Math.max(0, len - gap) : 0, o = off; off += len;
    return { ...s, dash: `${L} ${C - L}`, offset: String(-o) };
  });

  // arrivals by 30-minute slot, from an hour before the start to now / the last arrival
  const at = (t: string) => new Date(`${event.event_date}T${t.slice(0, 5)}:00+05:30`).getTime();
  const times = ci.map((d) => new Date(d.checked_in_at!).getTime());
  const lo = Math.min(at(event.start_time || '09:00') - 36e5, ...times);
  const hi = Math.max(lo + 6 * SLOT, ...times, Math.min(Date.now(), at(event.end_time || '18:00')));
  const nb = Math.min(24, Math.ceil((hi - lo) / SLOT));
  const bins = Array(nb).fill(0) as number[];
  times.forEach((t) => { bins[Math.min(nb - 1, Math.max(0, Math.floor((t - lo) / SLOT)))]++; });
  const mx = Math.max(1, ...bins);
  const last = bins.reduce((p, v, i) => (v ? i : p), -1);
  const slotTime = (i: number) => clock(new Date(lo + i * SLOT).toISOString(), event.tz);

  type Item = { d: (typeof all)[number]; kind: 'in' | 'approved' | 'rejected'; at: string; key: string };
  const feed: Item[] = [
    ...ci.map((d) => ({ d, kind: 'in' as const, at: d.checked_in_at!, key: `in-${d.id}` })),
    ...a.filter((d) => d.decided_at && d.source !== 'walkin' && (d.status === 'approved' || d.status === 'rejected')).map((d) => ({ d, kind: d.status as 'approved' | 'rejected', at: d.decided_at!, key: `dec-${d.id}` })),
  ].sort((x, y) => y.at.localeCompare(x.at)).slice(0, 10);
  const first = seen.current === null;
  const fresh = new Set(first ? [] : feed.filter((x) => !seen.current!.has(x.key)).map((x) => x.key));
  seen.current = new Set([...(seen.current || []), ...feed.map((x) => x.key)]);

  const cnt = (k: string) => all.filter((d) => d.status === k).length;
  const go = (q: string) => router.push(`/delegates?${q}`);
  const stats: [string, string, string, number, string][] = [
    ['in', 'Checked in', '#14b8c4', n.in, 'chk=in'],
    ['yet', 'Yet to check in', '#e0337a', n.yet, 'reg=approved&chk=out'],
    ['walk', 'Walk-ins', '#7c3aed', ci.filter((d) => d.source === 'walkin').length, 'reg=walkin'],
  ];
  const pipe: [string, number, string, string][] = [
    ['Invited', cnt('invited'), '#4f46e5', 'reg=invited'],
    ['Pending', cnt('pending'), '#ff6b5c', 'reg=pending'],
    ['Approved', cnt('approved'), '#14b8c4', 'reg=approved'],
    ['Rejected', cnt('rejected'), '#94a3b8', 'reg=rejected'],
    ['Walk-ins', all.filter((d) => d.source === 'walkin').length, '#7c3aed', 'reg=walkin'],
  ];

  return (
    <section className="band dash">
      <div className="dhero">
        <div className="dh-top">
          <div>
            <div className="dh-kick">Live attendance</div>
            <div className="dh-ev">{event.name}</div>
            <div className="dh-sub">{longDate(event.event_date)} · {eventWhen(event)} · {placeOf(event) || 'City to be set'}</div>
          </div>
          <span className="dh-live"><i />Live</span>
        </div>
        <div className="dh-tabs" role="tablist">
          {['All', ...LEVELS].map((l) => <button key={l} role="tab" aria-selected={lvl === l} className={lvl === l ? 'on' : ''} onClick={() => setLvl(l)}>{l}</button>)}
        </div>
        <div className="dh-body">
          <div className="donut">
            <svg viewBox="0 0 240 240" aria-hidden="true">
              <defs>
                <linearGradient id="gIn" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#5ef2d6" /><stop offset="1" stopColor="#14b8c4" /></linearGradient>
                <linearGradient id="gYet" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ff5c9a" /><stop offset="1" stopColor="#e0337a" /></linearGradient>
                <filter id="glow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="6" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
              </defs>
              <circle cx="120" cy="120" r="84" className="d-track" />
              {arcs.map((s) => <circle key={s.k} cx="120" cy="120" r="84" className="d-seg" stroke={`url(#${s.g})`} strokeWidth={s.k === 'in' ? 34 : 24} filter={s.k === 'in' ? 'url(#glow)' : undefined} strokeDasharray={s.dash} strokeDashoffset={s.offset} />)}
              <circle cx="120" cy="120" r="52" className="d-hole" />
            </svg>
            <div className="dc"><b><Count v={n.in} /></b><span>of {ap.length} approved checked in</span></div>
          </div>
          <ul className="dleg">
            {SEG.map((s) => <li key={s.k}><i style={{ background: s.c }} /><span>{s.l}</span><b><Count v={n[s.k]} /></b><em>{tot ? Math.round((n[s.k] / tot) * 100) : 0}%</em></li>)}
          </ul>
        </div>
      </div>

      <div className="dstats">
        {stats.map(([k, l, c, v, q]) => <button key={k} type="button" className="dstat" style={{ ['--c' as string]: c }} title="Show these delegates" onClick={() => go(q)}><span>{l} ›</span><b><Count v={v} /></b></button>)}
      </div>

      <div className="grid2 dgrid">
        <div className="dcard">
          <div className="row between"><h2>Arrivals by time</h2><span className="small">{times.length ? `peak ${mx} in 30 min` : ''}</span></div>
          <div className="dbars">
            {bins.map((v, i) => (
              <div key={i} className={`db ${i === last ? 'hot' : ''}`} title={`${slotTime(i)}: ${v}`}>
                <div className="db-v">{v || ''}</div><i style={{ height: ready ? `${(v / mx) * 100}%` : 0 }} /><span>{i % 2 ? '' : slotTime(i)}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="dcard">
          <h2>Latest activity</h2>
          <ul className="arr">
            {feed.length ? feed.map(({ d, kind, at, key }) => (
              <li key={key} className={fresh.has(key) ? 'new' : ''} data-act="open" title="View details" onClick={() => setOpen(d.id)}>
                <span className="av" style={{ ['--h' as string]: hue(d.name) }}>{initials(d.name)}</span>
                <div className="arr-m"><b>{d.name}</b><div><span className="pill">{d.company || '—'}</span>{d.source === 'walkin' && <span className="pill pw">Walk-in</span>}<span className={`pill feed-${kind}`}>{kind === 'in' ? 'Checked in' : kind === 'approved' ? 'Approved' : 'Rejected'}</span></div></div>
                <div className="arr-r"><time>{clock(at, event.tz)}</time><em>{levelOf(d)}</em></div>
              </li>
            )) : <li className="small">Nothing yet. Check-ins and decisions appear here live.</li>}
          </ul>
        </div>
      </div>

      <div className="dcard">
        <h2>Registration pipeline</h2>
        <div className="pipe">
          {pipe.map(([l, v, c, q]) => <button key={l} type="button" className="pipe-b" style={{ ['--c' as string]: c }} title={`Show ${l.toLowerCase()}`} onClick={() => go(q)}><b>{v}</b><span>{l} ›</span></button>)}
        </div>
      </div>
      <DelegateDetail d={open ? delegates.find((x) => x.id === open) || null : null} onClose={() => setOpen(null)} />
    </section>
  );
}
