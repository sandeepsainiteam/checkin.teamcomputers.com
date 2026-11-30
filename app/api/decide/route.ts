import { json, fail, loadEvent, requireStaff, route } from '@/lib/api';
import { sendConfirmation } from '@/lib/messaging';
import { writeDecision } from '@/lib/forms';
import { supabaseServer } from '@/lib/supabase/server';
import { REJECT_REASONS, type Delegate } from '@/lib/types';

/** Body: { id, approve: boolean, reason?, note? } — the database enforces approver-only and first-decision-wins. */
export const POST = route(async (req: Request) => {
  const me = await requireStaff();
  if (!me.can_approve) return fail('Only Shubham Kaparwan or Sandeep Saini can approve or reject', 403);
  const { id, approve, reason, note } = await req.json();
  if (!approve && !REJECT_REASONS.includes(reason)) return fail('Choose a rejection reason');
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc('decide', { p_delegate: id, p_approve: !!approve, p_reason: approve ? null : reason, p_note: note ?? null });
  if (error) return fail(error.message, 409);
  const d = data as Delegate;
  let messages = 0;
  if (approve) messages = (await sendConfirmation(await loadEvent(d.event_id), d)).length;
  await writeDecision(d.event_id, d, !!approve);
  return json({ delegate: d, messages });
});
