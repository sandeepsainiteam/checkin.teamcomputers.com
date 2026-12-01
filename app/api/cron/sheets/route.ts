import { json, fail, route } from '@/lib/api';
import { syncEventToSheet } from '@/lib/sheets';
import { importForm } from '@/lib/forms';
import { supabaseAdmin } from '@/lib/supabase/server';

/**
 * Every minute:
 * 1. pull new Google Form responses for events that haven't finished yet;
 * 2. catch up any export sheet that changed during a busy spell (or whose last sync failed).
 */
export const GET = route(async (req: Request) => {
  if (req.headers.get('authorization') !== `Bearer ${process.env.CRON_SECRET}`) return fail('Unauthorized', 401);
  const out: Record<string, unknown> = {};
  const since = new Date(Date.now() - 2 * 864e5).toISOString().slice(0, 10);
  const { data: forms } = await supabaseAdmin().from('events').select('id').not('form_sheet_id', 'is', null).gte('event_date', since);
  for (const e of forms || []) {
    try { out[`form:${e.id}`] = await importForm(e.id); } catch (err) { out[`form:${e.id}`] = { error: (err as Error).message }; }
  }
  const { data } = await supabaseAdmin().from('events').select('id').eq('sheet_dirty', true).not('sheet_id', 'is', null);
  for (const e of data || []) {
    try { out[e.id] = await syncEventToSheet(e.id); } catch (err) { out[e.id] = { error: (err as Error).message }; }
  }
  return json(out);
});
