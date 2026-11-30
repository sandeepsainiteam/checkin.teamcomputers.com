import { json, fail, route } from '@/lib/api';
import { sendReminder } from '@/lib/messaging';
import { remOf, reminderDue } from '@/lib/format';
import { supabaseAdmin } from '@/lib/supabase/server';
import type { Delegate, EventRow } from '@/lib/types';

export const maxDuration = 300;

/** Called every 15 minutes by Vercel Cron. Sends each scheduled reminder once, when it falls due. */
export const GET = route(async (req: Request) => {
  if (req.headers.get('authorization') !== `Bearer ${process.env.CRON_SECRET}`) return fail('Unauthorized', 401);
  const sb = supabaseAdmin();
  const today = new Date().toISOString().slice(0, 10);
  const { data: events } = await sb.from('events').select('*').gte('event_date', today);
  const done: string[] = [];
  for (const e of (events || []) as EventRow[]) {
    for (const key of ['t2', 'day'] as const) {
      const r = remOf(e, key);
      const due = reminderDue(e, key, r);
      const late = Date.now() - due.getTime();
      if (!r.on || r.sentAt || late < 0 || late > 6 * 3600e3) continue; // not due, already sent, or too stale
      // Claim it first so an overlapping run cannot send twice.
      const claimed = { ...e.rem, [key]: { ...r, sentAt: new Date().toISOString(), sentCount: 0 } };
      const { data: ok } = await sb.from('events').update({ rem: claimed }).eq('id', e.id)
        .is(`rem->${key}->>sentAt`, null).select('id');
      if (!ok?.length) continue;
      const { data } = await sb.from('delegates').select('*').eq('event_id', e.id).eq('status', 'approved');
      let n = 0;
      for (const d of (data || []) as Delegate[]) if ((await sendReminder(e, d, key, r)).length) n++;
      await sb.from('events').update({ rem: { ...claimed, [key]: { ...claimed[key], sentCount: n } } }).eq('id', e.id);
      done.push(`${e.name}: ${key} → ${n}`);
    }
  }
  return json({ done });
});
