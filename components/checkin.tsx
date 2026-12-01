'use client';
import { cleanScan } from '@/lib/format';
import { PeriPagePrintButton } from './PeriPage';
import { useEffect, useRef, useState } from 'react';
import { supabaseBrowser } from '@/lib/supabase/client';
import type { CheckInResult, Delegate, PrintJob } from '@/lib/types';
import { clock } from '@/lib/format';
import { useData } from './Data';
import { Badge } from './ui';

export interface ScanOutcome { kind: 'ok' | 'dup' | 'bad'; title: string; line: string; sub?: string; delegate?: Delegate; job?: PrintJob; at: number }

export function useCheckIn() {
  const { event, deskId, toast } = useData();
  const busy = useRef(false);

  const checkIn = async (code: string, method: 'camera' | 'usb' | 'lookup'): Promise<ScanOutcome | null> => {
    if (busy.current || !event) return null;
    busy.current = true;
    try {
      const { data, error } = await supabaseBrowser().rpc('check_in', { p_qr: cleanScan(code), p_method: method, p_desk: deskId });
      if (error) return { kind: 'bad', title: 'Could not check in', line: error.message, at: Date.now() };
      const r = data as CheckInResult;
      if (r.result === 'not_found') return { kind: 'bad', title: 'QR not recognised', line: 'This code is not a pass for this event.', at: Date.now() };
      if (r.result === 'not_approved') return { kind: 'bad', title: 'Not approved', line: `${r.delegate.name} — registration is ${r.delegate.status}.`, delegate: r.delegate, at: Date.now() };
      if (r.delegate.event_id !== event.id) return { kind: 'bad', title: 'Pass for another event', line: r.delegate.name, at: Date.now() };
      if (r.result === 'already') {
        return { kind: 'dup', title: 'Already Checked In', line: `${r.delegate.name} · ${r.delegate.company}`,
          sub: `Original check-in ${clock(r.delegate.checked_in_at, event.tz)}${r.delegate.check_in_method ? ` by ${r.delegate.check_in_method}` : ''}`, delegate: r.delegate, at: Date.now() };
      }
      return { kind: 'ok', title: 'Checked In', line: `${r.delegate.name} · ${r.delegate.company}`, sub: clock(r.delegate.checked_in_at, event.tz), delegate: r.delegate, job: r.job, at: Date.now() };
    } catch (e) {
      toast((e as Error).message);
      return null;
    } finally {
      busy.current = false;
    }
  };

  const queueBadge = async (d: Delegate, kind: 'reprint' | 'retry') => {
    const { error } = await supabaseBrowser().rpc('queue_badge', { p_delegate: d.id, p_desk: deskId, p_kind: kind });
    toast(error ? error.message : kind === 'reprint' ? 'Reprint sent to the printer' : 'Retrying the print');
  };

  return { checkIn, queueBadge };
}

export function ResultCard({ r, onReprint }: { r: ScanOutcome | null; onReprint?: (d: Delegate) => void }) {
  if (!r) return null;
  return (
    <div className={`result r-${r.kind}`} aria-live="assertive">
      <b>{r.title}</b>
      <div className="rl">{r.line}</div>
      {r.sub && <div className="small">{r.sub}</div>}
      {(r.kind === 'ok' || r.kind === 'dup') && r.delegate && (
        <div className="row" style={{ marginTop: 10, gap: 8 }}>
          <PeriPagePrintButton name={r.delegate.name} company={r.delegate.company} />
          {r.kind === 'dup' && onReprint && <button className="ghost sm" onClick={() => onReprint(r.delegate!)}>Reprint Badge</button>}
        </div>
      )}
    </div>
  );
}

/**
 * When the selected printer is set to "browser", this device prints badges itself.
 * It claims each queued job atomically so two open tabs never print the same badge twice.
 * For silent printing start Chrome with --kiosk-printing and set the label printer as default.
 */
export function BrowserPrinter() {
  const { desks, deskId, jobs } = useData();
  const desk = desks.find((d) => d.id === deskId);
  const [job, setJob] = useState<PrintJob | null>(null);
  const working = useRef(false);

  useEffect(() => {
    if (desk?.printer_kind !== 'browser' || working.current) return;
    const next = jobs.filter((j) => j.desk_id === desk.id && j.status === 'queued').sort((a, b) => a.created_at.localeCompare(b.created_at))[0];
    if (!next) return;
    working.current = true;
    (async () => {
      const sb = supabaseBrowser();
      const { data } = await sb.from('print_jobs').update({ status: 'printing', updated_at: new Date().toISOString() }).eq('id', next.id).eq('status', 'queued').select('id');
      if (!data?.length) { working.current = false; return; }
      setJob(next);
      await new Promise((r) => setTimeout(r, 150)); // let the badge render and fit
      let ok = true;
      try { window.print(); } catch { ok = false; }
      await sb.from('print_jobs').update({ status: ok ? 'done' : 'failed', error: ok ? null : 'Browser could not print', updated_at: new Date().toISOString() }).eq('id', next.id);
      if (ok && next.kind === 'test') await sb.from('desks').update({ last_test_at: new Date().toISOString() }).eq('id', desk.id);
      setJob(null);
      working.current = false;
    })();
  }, [desk, jobs]);

  return <div className="print-area">{job && <Badge name={job.name} company={job.company} />}</div>;
}
