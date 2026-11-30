import { json, fail, requireStaff, route } from '@/lib/api';
import { supabaseAdmin } from '@/lib/supabase/server';

/** Shows a desk's agent key to an organizer so they can set up the print agent on that laptop. */
export const GET = route(async (_: Request, ctx: { params: Promise<{ id: string }> }) => {
  await requireStaff();
  const { id } = await ctx.params;
  const { data } = await supabaseAdmin().from('desk_agents').select('agent_key').eq('desk_id', id).maybeSingle();
  if (!data) return fail('Desk not found', 404);
  return json({ key: data.agent_key });
});
