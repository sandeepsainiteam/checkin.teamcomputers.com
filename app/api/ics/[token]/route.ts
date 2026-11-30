import { supabaseAdmin } from '@/lib/supabase/server';
import { icsFile } from '@/lib/format';
import type { Delegate, EventRow } from '@/lib/types';

export async function GET(_: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const sb = supabaseAdmin();
  const { data: d } = await sb.from('delegates').select('*').eq('token', token).maybeSingle();
  if (!d || d.status !== 'approved') return new Response('Not found', { status: 404 });
  const { data: e } = await sb.from('events').select('*').eq('id', d.event_id).single();
  return new Response(icsFile(e as EventRow, d as Delegate), {
    headers: { 'Content-Type': 'text/calendar; charset=utf-8', 'Content-Disposition': 'attachment; filename="event.ics"' },
  });
}
