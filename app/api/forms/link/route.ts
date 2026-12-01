import { json, fail, requireStaff, route } from '@/lib/api';
import { importForm, linkForm } from '@/lib/forms';
import { supabaseAdmin } from '@/lib/supabase/server';

/** Body: { eventId, link } — link the event's Google Form response sheet (empty link unlinks), detect columns, import. */
export const POST = route(async (req: Request) => {
  await requireStaff();
  const { eventId, link } = await req.json();
  if (!String(link || '').trim()) {
    await supabaseAdmin().from('events').update({ form_sheet_id: null, form_tab: null, form_map: {}, form_error: null, form_synced_at: null, form_rows: 0 }).eq('id', eventId);
    return json({ unlinked: true });
  }
  try {
    const linked = await linkForm(eventId, String(link));
    let result: unknown = null;
    if (linked.map.name && linked.map.email) result = await importForm(eventId);
    return json({ ...linked, result });
  } catch (e) { return fail((e as Error).message, 502); }
});
