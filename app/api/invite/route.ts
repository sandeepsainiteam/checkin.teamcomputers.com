import { json, fail, loadEvent, requireStaff, route } from '@/lib/api';
import { sendInvitation } from '@/lib/messaging';
import { supabaseAdmin } from '@/lib/supabase/server';
import type { Delegate } from '@/lib/types';

export const maxDuration = 300;

/** Body: { eventId, mode: 'new' | 'all' | 'ids', ids?: string[] } */
export const POST = route(async (req: Request) => {
  await requireStaff();
  const { eventId, mode, ids } = await req.json();
  const e = await loadEvent(eventId);
  const sb = supabaseAdmin();
  let q = sb.from('delegates').select('*').eq('event_id', e.id).eq('status', 'invited');
  if (mode === 'new') q = q.is('invited_at', null);
  if (mode === 'ids') q = q.in('id', ids || []);
  const { data, error } = await q;
  if (error) return fail(error.message, 500);
  let sent = 0, failed = 0, logged = 0;
  for (const d of (data || []) as Delegate[]) {
    const r = await sendInvitation(e, d);
    if (r.length) await sb.from('delegates').update({ invited_at: new Date().toISOString() }).eq('id', d.id);
    r.forEach((x) => (x.status === 'sent' ? sent++ : x.status === 'failed' ? failed++ : logged++));
  }
  return json({ delegates: data?.length || 0, sent, failed, logged });
});
