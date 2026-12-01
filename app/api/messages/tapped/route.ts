import { json, fail, requireStaff, route } from '@/lib/api';
import { supabaseAdmin } from '@/lib/supabase/server';

/** Marks a WhatsApp message as sent after an organizer sent it from their own WhatsApp (tap-to-send). Body: { id } */
export const POST = route(async (req: Request) => {
  const s = await requireStaff();
  const { id } = await req.json();
  const { error } = await supabaseAdmin().from('messages')
    .update({ status: 'sent', error: null, provider_id: `whatsapp-app:${s.email}` })
    .eq('id', id).eq('channel', 'whatsapp').eq('status', 'logged');
  return error ? fail(error.message, 500) : json({ ok: true });
});
