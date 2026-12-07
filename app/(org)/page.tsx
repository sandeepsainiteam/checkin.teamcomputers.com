'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { useData } from '@/components/Data';
import { AppIcon, type IconName } from '@/components/Brand';
import { WalkInDialog } from '@/components/WalkIn';
import { supabaseBrowser } from '@/lib/supabase/client';
import { eventPhase, eventWhen, longDate } from '@/lib/format';
import type { EventRow } from '@/lib/types';

type Tile = { label: string; icon: IconName; href?: string; action?: 'walkin'; badge?: number; staff?: boolean };
type Counts = Record<string, { approved: number; inside: number; pending: number; total: number }>;
const PHASES = [['running', 'Running'], ['upcoming', 'Upcoming'], ['completed', 'Completed']] as const;

const t12 = (t?: string | null) => { if (!t) return ''; const [h, m] = t.split(':').map(Number); return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`; };
const daysTo = (d: string) => {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  return Math.round((new Date(`${d}T00:00:00Z`).getTime() - new Date(`${today}T00:00:00Z`).getTime()) / 864e5);
};

export default function Home() {
  const { me, events, event, setEventId, delegates } = useData();
  const router = useRouter();
  const [walk, setWalk] = useState(false);
  const [counts, setCounts] = useState<Counts>({});
  const grouped = useMemo(() => {
    const g = { running: [] as EventRow[], upcoming: [] as EventRow[], completed: [] as EventRow[] };
    events.forEach((e) => g[eventPhase(e)].push(e));
    g.upcoming.sort((a, b) => a.event_date.localeCompare(b.event_date));
    g.completed.sort((a, b) => b.event_date.localeCompare(a.event_date));
    return g;
  }, [events]);
  const [tab, setTab] = useState<'running' | 'upcoming' | 'completed'>('running');
  useEffect(() => { setTab(grouped.running.length ? 'running' : grouped.upcoming.length ? 'upcoming' : 'completed'); }, [grouped.running.length, grouped.upcoming.length]);

  useEffect(() => {
    supabaseBrowser().from('delegates').select('event_id,status,checked_in_at').then(({ data }) => {
      const c: Counts = {};
      (data || []).forEach((d: { event_id: string; status: string; checked_in_at: string | null }) => {
        const x = (c[d.event_id] ||= { approved: 0, inside: 0, pending: 0, total: 0 });
        x.total++;
        if (d.status === 'approved') { x.approved++; if (d.checked_in_at) x.inside++; }
        if (d.status === 'pending') x.pending++;
      });
      setCounts(c);
    });
  }, [events.length, delegates.length]);

  const pending = delegates.filter((d) => d.status === 'pending').length;
  const tiles: Tile[] = [
    { label: 'Scan & Check-in', icon: 'scan', href: '/scan', staff: true },
    { label: 'Live Dashboard', icon: 'dashboard', href: '/dashboard' },
    { label: 'Delegates', icon: 'delegates', href: '/delegates' },
    { label: 'Approvals', icon: 'approvals', href: '/approvals', badge: pending },
    { label: 'Invitations', icon: 'invite', href: '/invite' },
    { label: 'Reminders', icon: 'remind', href: '/reminders' },
    { label: 'Walk-in', icon: 'walkin', action: 'walkin', staff: true },
    { label: 'Badges & Printers', icon: 'printer', href: '/desks' },
    { label: 'Google Sheet', icon: 'sheet', href: '/event#sheet' },
    { label: 'New Event', icon: 'calendar', href: '/event?new=1' },
  ];
  const first = (me?.name || '').split(' ')[0];
  const focus = grouped.running.find((e) => e.id === event?.id) || grouped.running[0] || grouped.upcoming[0] || event;
  const list = grouped[tab];

  return (
    <section className="band home">
      {focus ? (
        <div className="bpass">
          <div className="bp-main">
            <div className="bp-hello">{first ? `Hello, ${first}` : 'Welcome'}</div>
            <div className="bp-state">{eventPhase(focus) === 'running' ? <span className="bp-live"><i />Live now</span> : eventPhase(focus) === 'upcoming' ? (daysTo(focus.event_date) === 1 ? 'Tomorrow' : `In ${daysTo(focus.event_date)} days`) : 'Ended'}</div>
            <div className="bp-name">{focus.name}</div>
            <dl className="bp-fields">
              <div><dt>Date</dt><dd>{new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${focus.event_date}T00:00:00Z`))}</dd></div>
              <div><dt>Time</dt><dd>{t12(focus.start_time)} – {t12(focus.end_time)}</dd></div>
              <div><dt>City</dt><dd>{focus.venue || 'To be set'}</dd></div>
            </dl>
            <div className="bp-actions">
              <Link className="btn bp-go" href="/dashboard" onClick={() => setEventId(focus.id)}>Live dashboard</Link>
              <Link className="btn bp-ghost" href="/scan" onClick={() => setEventId(focus.id)}>Scan a pass</Link>
            </div>
          </div>
        </div>
      ) : <div className="hello"><h1>{first ? `Hello, ${first}` : 'Welcome'}</h1></div>}

      <h2 className="sec">Quick Access</h2>
      <p className="sec-sub">Everything for your events in one place.</p>
      <div className="tiles">
        {tiles.map((t) => {
          const off = t.staff && !me?.can_checkin;
          const body = <>
            <span className="tile-ic"><AppIcon name={t.icon} />{!!t.badge && <em className="tile-badge">{t.badge}</em>}</span>
            <span className="tile-label">{t.label}</span>
          </>;
          return t.action
            ? <button key={t.label} className="tile" disabled={off || !event} onClick={() => setWalk(true)}>{body}</button>
            : <Link key={t.label} className={`tile ${off ? 'off' : ''}`} href={off ? '#' : t.href!} aria-disabled={off}>{body}</Link>;
        })}
      </div>

      <div className="row between" style={{ marginTop: 30 }}>
        <div><h2 className="sec">Events</h2><p className="sec-sub" style={{ margin: 0 }}>Tap an event to open its live dashboard.</p></div>
        <Link className="btn sm" href="/event?new=1">+ New event</Link>
      </div>
      <div className="pills" role="tablist">
        {PHASES.map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>
            {k === 'running' && <i className="live" />}{l}<span>{grouped[k].length}</span>
          </button>
        ))}
      </div>
      <div className="ev-list">
        {list.length ? list.map((e) => {
          const c = counts[e.id] || { approved: 0, inside: 0, pending: 0, total: 0 };
          const pct = c.approved ? Math.round((c.inside / c.approved) * 100) : 0;
          return (
            <button key={e.id} className={`ev-card ${event?.id === e.id ? 'sel' : ''}`} onClick={() => { setEventId(e.id); router.push('/dashboard'); }}>
              <div className="ev-date"><b>{new Date(`${e.event_date}T00:00:00Z`).getUTCDate()}</b><span>{new Intl.DateTimeFormat('en-IN', { month: 'short', timeZone: 'UTC' }).format(new Date(`${e.event_date}T00:00:00Z`))}</span></div>
              <div className="ev-body">
                <div className="row between" style={{ gap: 8 }}>
                  <b className="ev-name">{e.name}</b>
                  <span className={`phase ph-${tab}`}>{tab === 'running' ? 'Live now' : tab === 'upcoming' ? 'Upcoming' : 'Completed'}</span>
                </div>
                <div className="small">{longDate(e.event_date)} · {eventWhen(e)}</div>
                <div className="small">{e.venue || 'City to be set'}</div>
                <div className="ev-stats">
                  <span><b>{c.approved}</b> approved</span>
                  <span><b>{c.inside}</b> checked in</span>
                  {tab !== 'completed' && <span><b>{c.pending}</b> pending</span>}
                  {tab === 'completed' && <span><b>{pct}%</b> attendance</span>}
                </div>
                {tab !== 'upcoming' && <div className="meter thin"><i style={{ width: `${pct}%` }} /></div>}
              </div>
            </button>
          );
        }) : <div className="empty card">No {tab} events.{tab !== 'completed' && <> <Link href="/event?new=1">Create one</Link>.</>}</div>}
      </div>
      <WalkInDialog open={walk} onClose={() => setWalk(false)} />
    </section>
  );
}
