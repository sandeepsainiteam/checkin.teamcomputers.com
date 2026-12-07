import { notFound } from 'next/navigation';
import QRCode from 'qrcode';
import { supabaseAdmin } from '@/lib/supabase/server';
import { clock, eventWhen, googleCalendar, longDate, outlookCalendar, placeOf } from '@/lib/format';
import type { Delegate, EventRow } from '@/lib/types';

export const dynamic = 'force-dynamic';

export default async function Pass({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const sb = supabaseAdmin();
  const { data: d } = await sb.from('delegates').select('*').eq('token', token).maybeSingle<Delegate>();
  if (!d || d.status !== 'approved' || !d.qr) notFound();
  const { data: e } = await sb.from('events').select('*').eq('id', d.event_id).single<EventRow>();
  if (!e) notFound();
  const svg = await QRCode.toString(d.qr, { type: 'svg', margin: 2, errorCorrectionLevel: 'M' });

  return (
    <main className="public">
      <div className="pass">
        <div className="pass-top"><div className="small inv">Delegate pass</div><h2>{e.name}</h2></div>
        <div className="pass-mid">
          <div className="qr" dangerouslySetInnerHTML={{ __html: svg }} />
          <b className="pass-name">{d.name}</b>
          <div>{d.company}</div>
          <code className="small">{d.qr}</code>
        </div>
        <div className="pass-bot">
          <dl className="kv">
            <dt>Date</dt><dd>{longDate(e.event_date)}</dd>
            <dt>Time</dt><dd>{eventWhen(e)}</dd>
            <dt>Venue</dt><dd>{placeOf(e)}</dd>
          </dl>
          <div className="row">
            <a className="btn" href={googleCalendar(e)} target="_blank" rel="noopener">Add to Google Calendar</a>
            <a className="btn ghost" href={outlookCalendar(e)} target="_blank" rel="noopener">Outlook</a>
            <a className="btn ghost" href={`/api/ics/${d.token}`}>Apple / .ics</a>
          </div>
          <p className="small">Show this QR at the check-in desk. Your badge prints automatically.</p>
          {d.checked_in_at && <p className="card">Checked in at {clock(d.checked_in_at, e.tz)}.</p>}
        </div>
      </div>
    </main>
  );
}
