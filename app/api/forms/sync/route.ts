import { json, fail, requireStaff, route } from '@/lib/api';
import { importForm, readForm } from '@/lib/forms';
import { supabaseAdmin } from '@/lib/supabase/server';

/** Body: { eventId, headers?: true } — import new Form responses now, or (headers) list the Form's columns. */
export const POST = route(async (req: Request) => {
  await requireStaff();
  const { eventId, headers } = await req.json();
  try {
    if (headers) {
      const { data: e } = await supabaseAdmin().from('events').select('form_sheet_id,form_tab').eq('id', eventId).single();
      if (!e?.form_sheet_id) return fail('No form linked', 400);
      const r = await readForm(e.form_sheet_id, e.form_tab);
      return json({ headers: r.headers, rows: r.rows.length });
    }
    return json(await importForm(eventId));
  } catch (e) { return fail((e as Error).message, 502); }
});
