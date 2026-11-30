import { json, fail, route } from '@/lib/api';
import { badgeZpl } from '@/lib/zpl';
import { supabaseAdmin } from '@/lib/supabase/server';

/**
 * Used by the print agent on each check-in laptop. Authenticated by the desk's agent key.
 * GET  → claims queued jobs for this desk and returns them with ready-to-print ZPL.
 * POST → { id, ok, error? } reports the result of one job.
 */
async function desk(req: Request) {
  const key = req.headers.get('x-desk-key') || '';
  if (key.length < 20) throw fail('Missing desk key', 401);
  const sb = supabaseAdmin();
  const { data: a } = await sb.from('desk_agents').select('desk_id').eq('agent_key', key).maybeSingle();
  if (!a) throw fail('Unknown desk key', 401);
  const { data } = await sb.from('desks').select('id,name,printer_kind,printer_name,printer_address').eq('id', a.desk_id).single();
  if (!data) throw fail('Desk not found', 404);
  await sb.from('desks').update({ agent_seen_at: new Date().toISOString() }).eq('id', data.id);
  return data;
}

export const GET = route(async (req: Request) => {
  const d = await desk(req);
  const sb = supabaseAdmin();
  const { data: jobs } = await sb.from('print_jobs').select('*').eq('desk_id', d.id).eq('status', 'queued').order('created_at').limit(5);
  const claimed = [];
  for (const j of jobs || []) {
    const { data: ok } = await sb.from('print_jobs').update({ status: 'printing', updated_at: new Date().toISOString() })
      .eq('id', j.id).eq('status', 'queued').select('id');
    if (ok?.length) claimed.push({ id: j.id, kind: j.kind, name: j.name, company: j.company, zpl: badgeZpl(j.name, j.company) });
  }
  return json({ desk: d, jobs: claimed });
});

export const POST = route(async (req: Request) => {
  const d = await desk(req);
  const { id, ok, error } = await req.json();
  const { error: e } = await supabaseAdmin().from('print_jobs')
    .update({ status: ok ? 'done' : 'failed', error: ok ? null : String(error || 'Print failed'), updated_at: new Date().toISOString() })
    .eq('id', id).eq('desk_id', d.id);
  if (e) return fail(e.message, 500);
  if (ok) {
    const { data: j } = await supabaseAdmin().from('print_jobs').select('kind').eq('id', id).single();
    if (j?.kind === 'test') await supabaseAdmin().from('desks').update({ last_test_at: new Date().toISOString() }).eq('id', d.id);
  }
  return json({ ok: true });
});
