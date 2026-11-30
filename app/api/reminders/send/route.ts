import { json, fail, loadEvent, requireStaff, route } from '@/lib/api';
import { sendReminder } from '@/lib/messaging';
import { remOf } from '@/lib/format';
import { supabaseAdmin } from '@/lib/supabase/server';
import type { Delegate } from '@/lib/types';

export const maxDuration = 300;

/** Send a reminder now. Body: { eventId, key: 't2' | 'day' } */
export const POST = route(async (req: Request) => {
  await requireStaff();
  const { eventId, key } = await req.json();
  if (key !== 't2' && key !== 'day') return fail('Unknown reminder');
  const e = await loadEvent(eventId);
  const r = remOf(e, key);
  const sb = supabaseAdmin();
  const { data } = await sb.from('delegates').select('*').eq('event_id', e.id).eq('status', 'approved');
  let n = 0;
  for (const d of (data || []) as Delegate[]) if ((await sendReminder(e, d, key, r)).length) n++;
  await sb.from('events').update({ rem: { ...e.rem, [key]: { ...r, manualAt: new Date().toISOString(), manualCount: n } } }).eq('id', e.id);
  return json({ sent: n });
});
