'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useData } from './Data';
import { supabaseBrowser } from '@/lib/supabase/client';
import { BrowserPrinter } from './checkin';

const NAV = [
  { href: '/', label: 'Dashboard', icon: 'M3 13h8V3H3zm0 8h8v-6H3zm10 0h8V11h-8zm0-18v6h8V3z' },
  { href: '/scan', label: 'Scan', icon: 'M3 3h7v2H5v5H3zm11 0h7v7h-2V5h-5zM3 14h2v5h5v2H3zm16 0h2v7h-7v-2h5zM7 11h10v2H7z' },
  { href: '/delegates', label: 'Delegates', icon: 'M16 11a4 4 0 1 0-4-4 4 4 0 0 0 4 4zM8 11a3 3 0 1 0-3-3 3 3 0 0 0 3 3zm0 2c-2.7 0-8 1.3-8 4v3h8v-3c0-1 .4-2.2 1.6-3.2A13 13 0 0 0 8 13zm8 0c-3 0-9 1.5-9 4.5V20h18v-2.5c0-3-6-4.5-9-4.5z' },
  { href: '/approvals', label: 'Approvals', icon: 'M9 16.2 4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4z' },
  { href: '/invite', label: 'Invitations', icon: 'M20 4H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2zm0 4-8 5-8-5V6l8 5 8-5z', desk: true },
  { href: '/reminders', label: 'Reminders', icon: 'M12 22a2 2 0 0 0 2-2h-4a2 2 0 0 0 2 2zm6-6V11c0-3.1-1.6-5.6-4.5-6.3V4a1.5 1.5 0 0 0-3 0v.7C7.6 5.4 6 7.9 6 11v5l-2 2v1h16v-1z', desk: true },
  { href: '/desks', label: 'Badges & printers', icon: 'M19 8H5a3 3 0 0 0-3 3v6h4v4h12v-4h4v-6a3 3 0 0 0-3-3zm-3 11H8v-5h8zm3-7a1 1 0 1 1 1-1 1 1 0 0 1-1 1zM18 3H6v4h12z', desk: true },
  { href: '/event', label: 'Event setup', icon: 'M19 4h-1V2h-2v2H8V2H6v2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2zm0 16H5V9h14z', desk: true },
];

const Icon = ({ d }: { d: string }) => <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d={d} fill="currentColor" /></svg>;

export function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const { me, loading, events, event, setEventId, delegates, online } = useData();
  const pending = delegates.filter((d) => d.status === 'pending').length;
  const on = (h: string) => (h === '/' ? path === '/' : path.startsWith(h));

  if (!loading && !me) {
    return (
      <main className="login"><div className="login-card">
        <h1>No organizer access</h1>
        <p className="sub">This account isn’t on the Delegate Boarding organizer list. Ask an event admin to add you.</p>
        <button className="ghost wide" onClick={async () => { await supabaseBrowser().auth.signOut(); location.href = '/login'; }}>Sign out</button>
      </div></main>
    );
  }

  return (
    <>
      <header className="top">
        <div className="bar">
          <Link href="/" className="brand"><i /><span className="long">Delegate </span>Boarding</Link>
          {events.length > 0 && (
            <select aria-label="Event" value={event?.id || ''} onChange={(e) => setEventId(e.target.value)}>
              {events.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
            </select>
          )}
          <span className="me small">{me?.name}{me?.can_approve ? ' · approver' : ''}</span>
          <button className="ghost sm" onClick={async () => { await supabaseBrowser().auth.signOut(); location.href = '/login'; }}>Sign out</button>
        </div>
        <nav className="nav-top scroll">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className={on(n.href) ? 'on' : ''}>
              {n.label}{n.href === '/approvals' && pending > 0 && <span className="n">{pending}</span>}
            </Link>
          ))}
        </nav>
      </header>
      {!online && <div className="banner">Reconnecting… scans still save; the dashboard catches up when the connection returns.</div>}
      <main className="main">{loading ? <div className="empty">Loading…</div> : children}</main>
      <nav className="nav-bottom" aria-label="Main">
        {NAV.filter((n) => !n.desk).map((n) => (
          <Link key={n.href} href={n.href} className={on(n.href) ? 'on' : ''}>
            <Icon d={n.icon} /><span>{n.label}</span>
            {n.href === '/approvals' && pending > 0 && <em>{pending}</em>}
          </Link>
        ))}
        <Link href="/more" className={['/invite', '/reminders', '/desks', '/event', '/more'].some((h) => path.startsWith(h)) ? 'on' : ''}>
          <Icon d="M6 10a2 2 0 1 0 2 2 2 2 0 0 0-2-2zm12 0a2 2 0 1 0 2 2 2 2 0 0 0-2-2zm-6 0a2 2 0 1 0 2 2 2 2 0 0 0-2-2z" /><span>More</span>
        </Link>
      </nav>
      <BrowserPrinter />
    </>
  );
}

export function MoreMenu() {
  return (
    <section className="band">
      <h1>More</h1>
      <div className="more">
        {NAV.filter((n) => n.desk).map((n) => (
          <Link key={n.href} href={n.href} className="card more-item"><Icon d={n.icon} /><b>{n.label}</b></Link>
        ))}
        <Link href="/kiosk" className="card more-item"><Icon d="M4 4h16v12H4zm6 14h4v2h-4z" /><b>Self-service kiosk</b></Link>
      </div>
    </section>
  );
}
