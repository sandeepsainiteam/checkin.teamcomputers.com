import type { Delegate, EventRow, Reminder, Templates } from './types';

export const APP_URL = (process.env.NEXT_PUBLIC_APP_URL || '').replace(/\/$/, '');

const hm = (t: string) => t.slice(0, 5);

export function time12(t: string) {
  const [h, m] = hm(t).split(':').map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}

export function tzLabel(tz: string) {
  return ({ 'Asia/Kolkata': 'IST', 'Asia/Dubai': 'GST', 'Asia/Singapore': 'SGT', 'Europe/London': 'UK time' } as Record<string, string>)[tz] || tz;
}

export function longDate(d: string) {
  return new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(`${d}T00:00:00Z`),
  );
}

export function eventWhen(e: EventRow) {
  return `${time12(e.start_time)} – ${time12(e.end_time)} ${tzLabel(e.tz)}`;
}

export function clock(ts: string | null | undefined, tz: string) {
  if (!ts) return '';
  return new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: tz }).format(new Date(ts));
}

export function dayClock(ts: string | null | undefined, tz: string) {
  if (!ts) return '';
  return new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: tz }).format(new Date(ts));
}

/** Offset in minutes of `tz` from UTC at a given instant. */
function tzOffsetMinutes(tz: string, at: Date) {
  const p = new Intl.DateTimeFormat('en-US', {
    timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).formatToParts(at);
  const g = (t: string) => Number(p.find((x) => x.type === t)?.value);
  const asUtc = Date.UTC(g('year'), g('month') - 1, g('day'), g('hour'), g('minute'), g('second'));
  return Math.round((asUtc - at.getTime()) / 60000);
}

/** A wall-clock date + time in `tz` → the real instant. */
export function zonedInstant(date: string, time: string, tz: string) {
  const naive = new Date(`${date}T${hm(time)}:00Z`);
  const off = tzOffsetMinutes(tz, naive);
  return new Date(naive.getTime() - off * 60000);
}

export function addDays(date: string, n: number) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function reminderDue(e: EventRow, key: 't2' | 'day', r: Reminder) {
  return zonedInstant(addDays(e.event_date, key === 't2' ? -2 : 0), r.time, e.tz);
}

export const registerLink = (d: Pick<Delegate, 'token'>) => `${APP_URL}/r/${d.token}`;
export const passLink = (d: Pick<Delegate, 'token'>) => `${APP_URL}/p/${d.token}`;
export const icsLink = (d: Pick<Delegate, 'token'>) => `${APP_URL}/api/ics/${d.token}`;

/** Venue name + city, e.g. "Taj MG Road, Bengaluru" or just the city when no venue is set. */
export const placeOf = (e: Pick<EventRow, 'venue'> & { place?: string }) => [e.place, e.venue].filter((x) => x && x.trim()).join(', ');

export function googleCalendar(e: EventRow) {
  const f = (t: string) => `${e.event_date.replace(/-/g, '')}T${hm(t).replace(':', '')}00`;
  const q = new URLSearchParams({
    action: 'TEMPLATE', text: e.name, dates: `${f(e.start_time)}/${f(e.end_time)}`, ctz: e.tz, location: placeOf(e),
    details: 'Show your Delegate Boarding QR pass at check-in.',
  });
  return `https://calendar.google.com/calendar/render?${q}`;
}

export function outlookCalendar(e: EventRow) {
  const s = zonedInstant(e.event_date, e.start_time, e.tz).toISOString();
  const en = zonedInstant(e.event_date, e.end_time, e.tz).toISOString();
  const q = new URLSearchParams({ subject: e.name, startdt: s, enddt: en, location: placeOf(e), body: 'Show your QR pass at check-in.' });
  return `https://outlook.office.com/calendar/0/deeplink/compose?${q}`;
}

export function icsFile(e: EventRow, d: Delegate) {
  const z = (x: Date) => x.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const esc = (s: string) => s.replace(/([,;\\])/g, '\\$1').replace(/\n/g, '\\n');
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Team Computers//Delegate Boarding//EN', 'METHOD:PUBLISH', 'BEGIN:VEVENT',
    `UID:${d.id}@delegate-boarding`, `DTSTAMP:${z(new Date())}`,
    `DTSTART:${z(zonedInstant(e.event_date, e.start_time, e.tz))}`, `DTEND:${z(zonedInstant(e.event_date, e.end_time, e.tz))}`,
    `SUMMARY:${esc(e.name)}`, `LOCATION:${esc(placeOf(e))}`,
    `DESCRIPTION:${esc(`Your QR pass: ${passLink(d)}`)}`, `URL:${passLink(d)}`,
    'BEGIN:VALARM', 'TRIGGER:-PT2H', 'ACTION:DISPLAY', 'DESCRIPTION:Reminder', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR',
  ].join('\r\n');
}

/** Fill {{placeholders}} in organizer copy. */
export function fill(text: string, e: EventRow, d?: Partial<Delegate>) {
  const map: Record<string, string> = {
    name: d?.name || 'Delegate',
    company: d?.company || '',
    event: e.name,
    date: longDate(e.event_date),
    time: eventWhen(e),
    venue: placeOf(e),
    link: d?.token ? registerLink(d as Delegate) : `${APP_URL}/r/…`,
    pass: d?.token ? passLink(d as Delegate) : `${APP_URL}/p/…`,
    calendar: googleCalendar(e),
  };
  return (text || '').replace(/\{\{(\w+)\}\}/g, (m, k: string) => map[k] ?? m);
}

export const DEFAULT_TPL: Templates = {
  subject: "You're invited: {{event}}",
  email:
    'Dear {{name}},\n\nTeam Computers would be delighted to host you at {{event}} on {{date}}, {{time}}, at {{venue}}.\n\nPlease register using your personal link:\n{{link}}\n\nWarm regards,\nTeam Computers Events',
  wa: "Hi {{name}}, you're invited to *{{event}}* on {{date}} at {{venue}}.\nRegister here: {{link}}",
  image: '',
  channels: { email: true, wa: true },
};

export const DEFAULT_REM: { t2: Reminder; day: Reminder } = {
  t2: { on: true, time: '10:00', email: true, wa: true, text: 'Hi {{name}}, a reminder that {{event}} is in two days: {{date}}, {{time}}, at {{venue}}. Keep your QR pass handy for check-in: {{pass}}' },
  day: { on: true, time: '08:00', email: true, wa: true, text: 'Good morning {{name}}! {{event}} is today, {{time}}, at {{venue}}. Show this QR pass at the check-in desk: {{pass}}' },
};

export const tplOf = (e: EventRow): Templates => ({ ...DEFAULT_TPL, ...e.tpl, channels: { ...DEFAULT_TPL.channels, ...(e.tpl?.channels || {}) } });
export const remOf = (e: EventRow, k: 't2' | 'day'): Reminder => ({ ...DEFAULT_REM[k], ...(e.rem?.[k] || {}) });

export const nameOf = (email?: string | null) =>
  (email || '').split('@')[0].split('.').map((w) => (w ? w[0].toUpperCase() + w.slice(1) : '')).join(' ');

/** Today's date (YYYY-MM-DD) in a time zone. */
export function todayIn(tz: string) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

/** Running = today in the event's time zone; Upcoming = later; Completed = earlier. */
export function eventPhase(e: Pick<EventRow, 'event_date' | 'tz'>): 'running' | 'upcoming' | 'completed' {
  const t = todayIn(e.tz);
  return e.event_date === t ? 'running' : e.event_date > t ? 'upcoming' : 'completed';
}

/** wa.me link that opens WhatsApp (phone app or WhatsApp Web) with the message typed in. Indian 10-digit numbers get +91. */
export function waLink(phone: string, text: string) {
  let n = phone.replace(/[^\d]/g, '').replace(/^0+/, '');
  if (n.length === 10) n = `91${n}`;
  return `https://wa.me/${n}?text=${encodeURIComponent(text)}`;
}

/** USB scanners set to another keyboard language type "-" as "/" or "_" and can shift digits ("5" → "%").
 *  Pass codes are only letters, digits and "-", so map those slips back before looking the code up. */
export function cleanScan(raw: string): string {
  const shifted: Record<string, string> = { '!': '1', '@': '2', '#': '3', '$': '4', '%': '5', '^': '6', '&': '7', '*': '8', '(': '9', ')': '0' };
  return String(raw || '').trim().toUpperCase()
    .replace(/[!@#$%^&*()]/g, (c) => shifted[c])
    .replace(/[\/_ß?]/g, '-').replace(/[^A-Z0-9-]/g, '');
}
