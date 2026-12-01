import { json, fail, loadEvent, requireStaff, route } from '@/lib/api';
import { mailchimpConfigured, syncInvitees } from '@/lib/mailchimp';
import { supabaseAdmin } from '@/lib/supabase/server';
import type { Delegate } from '@/lib/types';

export const maxDuration = 300;

/** Body: { eventId } — puts every invitee (status invited, with email) into the Mailchimp audience, tagged with the event. */
export const POST = route(async (req: Request) => {
  await requireStaff();
  if (!mailchimpConfigured()) return fail('Mailchimp is not set up yet: add MAILCHIMP_API_KEY and MAILCHIMP_AUDIENCE_ID in Vercel.', 400);
  const { eventId } = await req.json();
  const e = await loadEvent(eventId);
  const sb = supabaseAdmin();
  const { data, error } = await sb.from('delegates').select('*').eq('event_id', e.id).eq('status', 'invited').neq('email', '');
  if (error) return fail(error.message, 500);
  const list = (data || []) as Delegate[];
  const { tag, results } = await syncInvitees(e, list);
  const now = new Date().toISOString();
  for (const r of results) {
    const d = list.find((x) => x.id === r.id)!;
    await sb.from('messages').insert({
      event_id: e.id, delegate_id: d.id, kind: 'invitation', channel: 'email', recipient: d.email,
      body: r.ok ? `Added to Mailchimp audience with tag "${tag}"` : `Mailchimp: ${r.error}`,
      status: r.ok ? 'sent' : 'failed', error: r.ok ? null : r.error ?? null, provider_id: r.ok ? `mailchimp:${tag}` : null,
    });
    if (r.ok && !d.invited_at) await sb.from('delegates').update({ invited_at: now }).eq('id', d.id);
  }
  return json({ tag, synced: results.filter((r) => r.ok).length, failed: results.filter((r) => !r.ok).length });
});
