import { json, fail, loadDelegate, loadEvent, requireStaff, route } from '@/lib/api';
import { sendConfirmation } from '@/lib/messaging';
import { supabaseAdmin } from '@/lib/supabase/server';

/** Send an approved delegate's QR pass again, optionally to a corrected email. Body: { id, email? } */
export const POST = route(async (req: Request) => {
  await requireStaff();
  const { id, email } = await req.json();
  let d = await loadDelegate(id);
  if (d.status !== 'approved' || !d.qr) return fail('Only approved delegates have a QR pass to send.');
  const to = String(email || d.email || '').trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) return fail('Enter a valid email address.');
  if (to !== (d.email || '').toLowerCase()) {
    const { data, error } = await supabaseAdmin().from('delegates').update({ email: to }).eq('id', d.id).select('*').single();
    if (error) return fail(error.message, 500);
    d = data;
  }
  const r = await sendConfirmation(await loadEvent(d.event_id), d);
  return json({ to, results: r.map((x) => x.status) });
});
