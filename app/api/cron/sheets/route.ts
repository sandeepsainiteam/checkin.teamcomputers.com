import { json, fail, route } from '@/lib/api';
import { syncEventToSheet } from '@/lib/sheets';
import { supabaseAdmin } from '@/lib/supabase/server';

/** Every minute: catch up any sheet that changed during a busy spell (or whose last sync failed). */
export const GET = route(async (req: Request) => {
  if (req.headers.get('authorization') !== `Bearer ${process.env.CRON_SECRET}`) return fail('Unauthorized', 401);
  const { data } = await supabaseAdmin().from('events').select('id').eq('sheet_dirty', true).not('sheet_id', 'is', null);
  const out: Record<string, unknown> = {};
  for (const e of data || []) {
    try { out[e.id] = await syncEventToSheet(e.id); } catch (err) { out[e.id] = { error: (err as Error).message }; }
  }
  return json(out);
});
