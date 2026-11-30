import { json, fail, requireStaff, route } from '@/lib/api';
import { parseSheetId, syncEventToSheet } from '@/lib/sheets';
import { supabaseAdmin } from '@/lib/supabase/server';

/** Body: { eventId, link } — link a spreadsheet (empty link unlinks) and run the first sync. */
export const POST = route(async (req: Request) => {
  await requireStaff();
  const { eventId, link } = await req.json();
  const sb = supabaseAdmin();
  if (!String(link || '').trim()) {
    await sb.from('events').update({ sheet_id: null, sheet_error: null, sheet_synced_at: null, sheet_dirty: false }).eq('id', eventId);
    return json({ unlinked: true });
  }
  const id = parseSheetId(String(link));
  if (!id) return fail('That doesn’t look like a Google Sheets link');
  await sb.from('events').update({ sheet_id: id, sheet_error: null }).eq('id', eventId);
  try { return json(await syncEventToSheet(eventId)); } catch (e) { return fail((e as Error).message, 502); }
});
