'use client';
import Link from 'next/link';
import { useData } from '@/components/Data';
import { Empty, WalkChip } from '@/components/ui';
import { clock, eventWhen, longDate } from '@/lib/format';

export default function Dashboard() {
  const { event, delegates } = useData();
  if (!event) return <section className="band"><Empty><h1>No events yet</h1><p>Create your first event to get started.</p><Link className="btn" href="/event?new=1">Create event</Link></Empty></section>;

  const approved = delegates.filter((d) => d.status === 'approved');
  const inside = approved.filter((d) => d.checked_in_at);
  const yet = approved.length - inside.length;
  const pct = approved.length ? Math.round((inside.length / approved.length) * 100) : 0;
  const feed = [...inside].sort((a, b) => b.checked_in_at!.localeCompare(a.checked_in_at!)).slice(0, 10);
  const count = (s: string) => delegates.filter((d) => d.status === s).length;
  const byMethod = inside.reduce<Record<string, number>>((m, d) => ((m[d.check_in_method || 'other'] = (m[d.check_in_method || 'other'] || 0) + 1), m), {});
  const maxM = Math.max(1, ...Object.values(byMethod));
  const label: Record<string, string> = { camera: 'Phone camera', usb: 'USB scanner', lookup: 'Manual lookup', 'walk-in': 'Walk-in' };

  return (
    <section className="band">
      <h1>Live attendance</h1>
      <p className="sub">{event.name} · {longDate(event.event_date)}, {eventWhen(event)} · {event.venue || 'Venue to be set'}</p>
      <div className="kpis">
        <div className="kpi"><b>{approved.length}</b><span>Approved</span></div>
        <div className="kpi key"><b>{inside.length}</b><span>Checked In</span></div>
        <div className="kpi"><b>{yet}</b><span>Yet to Check In</span></div>
      </div>
      <div className="meter"><i style={{ width: `${pct}%` }} /></div>
      <p className="small">{pct}% of approved delegates have arrived{inside.some((d) => d.source === 'walkin') ? ` · includes ${inside.filter((d) => d.source === 'walkin').length} walk-in(s)` : ''}</p>
      <div className="grid2" style={{ marginTop: 18 }}>
        <div>
          <h2>Latest arrivals</h2>
          <ol className="feed">
            {feed.length ? feed.map((d) => (
              <li key={d.id}><time>{clock(d.checked_in_at, event.tz)}</time><div><div className="dl-co">{d.company}</div><b>{d.name}</b> <WalkChip d={d} /><div className="small">{d.designation ? `${d.designation} · ` : ''}{label[d.check_in_method || ''] || d.check_in_method}</div></div></li>
            )) : <li className="small">No one has checked in yet.</li>}
          </ol>
        </div>
        <div>
          <h2>Registration pipeline</h2>
          <table><tbody>
            {[['Invited, not registered', count('invited')], ['Pending Approval', count('pending')], ['Approved', count('approved')], ['Rejected', count('rejected')], ['Walk-ins', delegates.filter((d) => d.source === 'walkin').length]].map(([k, v]) => (
              <tr key={k}><td>{k}</td><td style={{ textAlign: 'right', fontWeight: 800 }}>{v}</td></tr>
            ))}
          </tbody></table>
          <h2 style={{ marginTop: 20 }}>Check-ins by method</h2>
          {Object.keys(byMethod).length ? Object.entries(byMethod).map(([k, v]) => (
            <div key={k} style={{ marginBottom: 8 }}><div className="row between"><span>{label[k] || k}</span><b>{v}</b></div><div className="meter" style={{ height: 8 }}><i style={{ width: `${(v / maxM) * 100}%` }} /></div></div>
          )) : <p className="small">Appears once delegates arrive.</p>}
        </div>
      </div>
    </section>
  );
}
