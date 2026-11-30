'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useData } from './Data';
import { supabaseBrowser } from '@/lib/supabase/client';
import { BrowserPrinter } from './checkin';
import { AppIcon, Logo, type IconName } from './Brand';

const MENU: { href: string; label: string; icon: IconName }[] = [
  { href: '/', label: 'Home', icon: 'calendar' },
  { href: '/scan', label: 'Scan & Check-in', icon: 'scan' },
  { href: '/dashboard', label: 'Live Dashboard', icon: 'dashboard' },
  { href: '/delegates', label: 'Delegates', icon: 'delegates' },
  { href: '/approvals', label: 'Approvals', icon: 'approvals' },
  { href: '/invite', label: 'Invitations', icon: 'invite' },
  { href: '/reminders', label: 'Reminders', icon: 'remind' },
  { href: '/desks', label: 'Badges & Printers', icon: 'printer' },
  { href: '/event', label: 'Event Setup', icon: 'event' },
  { href: '/kiosk', label: 'Self-service Kiosk', icon: 'kiosk' },
];

const Svg = ({ d, size = 24 }: { d: string; size?: number }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true"><path d={d} fill="currentColor" /></svg>
);
const I = {
  menu: 'M3 6h18v2H3zm0 5h18v2H3zm0 5h18v2H3z',
  bell: 'M12 22a2 2 0 0 0 2-2h-4a2 2 0 0 0 2 2zm6-6v-5c0-3.1-1.6-5.6-4.5-6.3V4a1.5 1.5 0 0 0-3 0v.7C7.6 5.4 6 7.9 6 11v5l-2 2v1h16v-1z',
  home: 'M12 3 2 12h3v8h5v-6h4v6h5v-8h3z',
  people: 'M16 11a3.5 3.5 0 1 0-3.5-3.5A3.5 3.5 0 0 0 16 11zM8 11a3 3 0 1 0-3-3 3 3 0 0 0 3 3zm0 2c-2.6 0-7 1.3-7 3.8V19h7v-2.2c0-1.4.6-2.6 1.7-3.6A11 11 0 0 0 8 13zm8 0c-2.8 0-8 1.4-8 4.2V19h16v-1.8c0-2.8-5.2-4.2-8-4.2z',
  check: 'M9.5 16.2 5.3 12l-1.4 1.4 5.6 5.6 11-11-1.4-1.4z',
  chart: 'M4 13h7V4H4zm0 7h7v-5H4zm9 0h7v-9h-7zm0-16v5h7V4z',
  scan: 'M4 4h6v2H6v4H4zm10 0h6v6h-2V6h-4zM4 14h2v4h4v2H4zm14 0h2v6h-6v-2h4zM8 8h3v3H8zm5 0h3v3h-3zm-5 5h3v3H8zm5 0h3v3h-3z',
};

const initials = (n?: string) => (n || '?').split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase();

export function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const { me, loading, events, event, setEventId, delegates, online } = useData();
  const [drawer, setDrawer] = useState(false);
  const [menu, setMenu] = useState(false);
  useEffect(() => { setDrawer(false); setMenu(false); }, [path]);
  const pending = delegates.filter((d) => d.status === 'pending').length;
  const on = (h: string) => (h === '/' ? path === '/' : path.startsWith(h));
  const signOut = async () => { await supabaseBrowser().auth.signOut(); location.href = '/login'; };

  if (!loading && !me) {
    return (
      <main className="login"><div className="login-card">
        <Logo height={34} />
        <h1 style={{ marginTop: 18 }}>No organizer access</h1>
        <p className="sub">This account isn’t on the Delegate Boarding organizer list. Ask an event admin to add you.</p>
        <button className="ghost wide" onClick={signOut}>Sign out</button>
      </div></main>
    );
  }

  return (
    <div className={`app ${drawer ? 'drawer-open' : ''}`}>
      <header className="hdr">
        <button className="icon-btn hamb" aria-label="Open menu" onClick={() => setDrawer(true)}><Svg d={I.menu} size={28} /></button>
        <Link href="/" className="hdr-logo" aria-label="Home"><Logo height={30} /><span className="hdr-app">Delegate Boarding</span></Link>
        {events.length > 0 && (
          <select className="hdr-event" aria-label="Event" value={event?.id || ''} onChange={(e) => setEventId(e.target.value)}>
            {events.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
          </select>
        )}
        <Link href="/approvals" className="icon-btn bell" aria-label={`${pending} pending approvals`}>
          <Svg d={I.bell} size={28} />{pending > 0 && <em>{pending > 99 ? '99+' : pending}</em>}
        </Link>
        <span className="hdr-sep" />
        <div className="avatar-wrap">
          <button className="avatar" aria-label="Account" onClick={() => setMenu(!menu)}>{initials(me?.name)}</button>
          {menu && (
            <div className="acct">
              <b>{me?.name}</b><div className="small">{me?.email}</div>
              <div className="small" style={{ margin: '6px 0 10px' }}>{me?.can_approve ? 'Approver · Check-in' : 'Check-in staff'}</div>
              <button className="ghost sm wide" onClick={signOut}>Sign out</button>
            </div>
          )}
        </div>
      </header>

      <aside className="drawer" aria-label="Menu">
        <div className="drawer-top"><Logo height={28} /><button className="icon-btn close" aria-label="Close menu" onClick={() => setDrawer(false)}>×</button></div>
        <nav>
          {MENU.map((m) => (
            <Link key={m.href} href={m.href} className={on(m.href) ? 'on' : ''}>
              <AppIcon name={m.icon} size={34} /><span>{m.label}</span>
              {m.href === '/approvals' && pending > 0 && <em>{pending}</em>}
            </Link>
          ))}
        </nav>
      </aside>
      <div className="scrim" onClick={() => setDrawer(false)} />

      {!online && <div className="banner">Reconnecting… scans still save; the dashboard catches up when the connection returns.</div>}
      <main className="main">
        {loading ? <div className="empty">Loading…</div> : children}
        <footer className="foot">© {new Date().getFullYear()} Team Computers Pvt. Ltd. &nbsp;|&nbsp; All rights reserved.</footer>
      </main>

      <nav className="tabbar" aria-label="Main">
        <Link href="/" className={on('/') ? 'on' : ''}><Svg d={I.home} /><span>Home</span></Link>
        <Link href="/dashboard" className={on('/dashboard') ? 'on' : ''}><Svg d={I.chart} /><span>Dashboard</span></Link>
        <Link href="/scan" className="fab" aria-label="Scan"><Svg d={I.scan} size={30} /></Link>
        <Link href="/delegates" className={on('/delegates') ? 'on' : ''}><Svg d={I.people} /><span>Delegates</span></Link>
        <Link href="/approvals" className={on('/approvals') ? 'on' : ''}><Svg d={I.check} /><span>Approvals</span>{pending > 0 && <em>{pending}</em>}</Link>
      </nav>
      <BrowserPrinter />
    </div>
  );
}

export function MoreMenu() {
  return (
    <section className="band">
      <h1>More</h1>
      <div className="tiles">
        {MENU.slice(5).map((m) => (
          <Link key={m.href} href={m.href} className="tile"><span className="tile-ic"><AppIcon name={m.icon} /></span><span className="tile-label">{m.label}</span></Link>
        ))}
      </div>
    </section>
  );
}
