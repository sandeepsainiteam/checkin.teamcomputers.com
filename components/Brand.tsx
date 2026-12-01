'use client';
import { useEffect, useState } from 'react';

/**
 * Team Computers logo. Drop the official file at public/brand/team-computers-logo.png
 * (or .svg and change LOGO). Until it exists, a plain text wordmark is shown.
 */
const LOGO = '/brand/team-computers-logo.png';

export function Logo({ height = 30, sub = false }: { height?: number; sub?: boolean }) {
  const [ok, setOk] = useState(false);
  useEffect(() => { const i = new Image(); i.onload = () => setOk(true); i.src = LOGO; }, []);
  const mark = ok
    // eslint-disable-next-line @next/next/no-img-element
    ? <img src={LOGO} alt="Team Computers" height={height} style={{ height, width: 'auto', display: 'block' }} />
    : <span className="wordmark" style={{ fontSize: height * 0.5, height, display: 'flex', alignItems: 'center' }}>Team Computers</span>;
  return sub ? <span className="logo-lockup">{mark}<span className="logo-sub">Delegate Boarding</span></span> : mark;
}

type IconName = 'scan' | 'dashboard' | 'delegates' | 'approvals' | 'invite' | 'remind' | 'walkin' | 'printer' | 'event' | 'kiosk' | 'sheet' | 'calendar';

const GRAD: Record<IconName, [string, string]> = {
  scan: ['#5b8cff', '#2f4bd8'], dashboard: ['#2dd4bf', '#0d9488'], delegates: ['#ffa94d', '#ff6b3d'], approvals: ['#4ade80', '#059669'],
  invite: ['#a78bfa', '#6d28d9'], remind: ['#fcd34d', '#f59e0b'], walkin: ['#f9a8d4', '#db2777'], printer: ['#7dd3fc', '#0284c7'],
  event: ['#fda4af', '#e11d48'], kiosk: ['#a5b4fc', '#4f46e5'], sheet: ['#86efac', '#16a34a'], calendar: ['#93c5fd', '#2563eb'],
};

const GLYPH: Record<IconName, string> = {
  scan: 'M4 4h6v2H6v4H4zm10 0h6v6h-2V6h-4zM4 14h2v4h4v2H4zm14 0h2v6h-6v-2h4zM8 8h3v3H8zm5 0h3v3h-3zm-5 5h3v3H8zm5 0h3v3h-3z',
  dashboard: 'M4 13h7V4H4zm0 7h7v-5H4zm9 0h7v-9h-7zm0-16v5h7V4z',
  delegates: 'M16 11a3.5 3.5 0 1 0-3.5-3.5A3.5 3.5 0 0 0 16 11zM8 11a3 3 0 1 0-3-3 3 3 0 0 0 3 3zm0 2c-2.6 0-7 1.3-7 3.8V19h7v-2.2c0-1.4.6-2.6 1.7-3.6A11 11 0 0 0 8 13zm8 0c-2.8 0-8 1.4-8 4.2V19h16v-1.8c0-2.8-5.2-4.2-8-4.2z',
  approvals: 'M9.5 16.2 5.3 12l-1.4 1.4 5.6 5.6 11-11-1.4-1.4z',
  invite: 'M20 5H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2zm0 3.2-8 5-8-5V7l8 5 8-5z',
  remind: 'M12 22a2 2 0 0 0 2-2h-4a2 2 0 0 0 2 2zm6-6v-5c0-3.1-1.6-5.6-4.5-6.3V4a1.5 1.5 0 0 0-3 0v.7C7.6 5.4 6 7.9 6 11v5l-2 2v1h16v-1z',
  walkin: 'M13.5 5.5a2 2 0 1 0-2-2 2 2 0 0 0 2 2zM9.8 8.9 7 23h2.1l1.8-8 2.1 2v6h2v-7.5l-2.1-2 .6-3A7.3 7.3 0 0 0 19 13v-2a5 5 0 0 1-4.3-2.4l-1-1.6a2.1 2.1 0 0 0-1.7-1 2 2 0 0 0-.8.2L6 8.3V13h2V9.6z',
  printer: 'M19 8H5a3 3 0 0 0-3 3v6h4v4h12v-4h4v-6a3 3 0 0 0-3-3zm-3 11H8v-5h8zM18 3H6v4h12z',
  event: 'M19.4 13a7.6 7.6 0 0 0 0-2l2.1-1.6-2-3.5-2.5 1a7.4 7.4 0 0 0-1.7-1L15 3h-4l-.4 2.7a7.4 7.4 0 0 0-1.7 1l-2.5-1-2 3.5L6.6 11a7.6 7.6 0 0 0 0 2l-2.1 1.6 2 3.5 2.5-1a7.4 7.4 0 0 0 1.7 1L11 21h4l.4-2.7a7.4 7.4 0 0 0 1.7-1l2.5 1 2-3.5zM13 15.5a3.5 3.5 0 1 1 3.5-3.5 3.5 3.5 0 0 1-3.5 3.5z',
  kiosk: 'M4 3h16v13H4zm2 2v9h12V5zm3 13h6v2h2v2H7v-2h2z',
  sheet: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zm-1 7V3.5L18.5 9zM7 12h4v2H7zm6 0h4v2h-4zm-6 4h4v2H7zm6 0h4v2h-4z',
  calendar: 'M19 4h-1V2h-2v2H8V2H6v2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2zm0 16H5V9h14zM7 11h5v5H7z',
};

export function AppIcon({ name, size = 54 }: { name: IconName; size?: number }) {
  const [a, b] = GRAD[name];
  const id = `g-${name}`;
  return (
    <svg width={size} height={size} viewBox="0 0 54 54" aria-hidden="true" className="app-icon">
      <defs><linearGradient id={id} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={a} /><stop offset="1" stopColor={b} /></linearGradient></defs>
      <rect x="1" y="3" width="52" height="50" rx="15" fill={b} opacity=".25" />
      <rect x="1" y="1" width="52" height="50" rx="15" fill={`url(#${id})`} />
      <rect x="1" y="1" width="52" height="25" rx="15" fill="#fff" opacity=".12" />
      <g transform="translate(13 12) scale(1.17)"><path d={GLYPH[name]} fill="#fff" /></g>
    </svg>
  );
}
export type { IconName };
