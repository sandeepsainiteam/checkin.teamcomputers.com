import { json, fail, route } from '@/lib/api';
import { syncSoon } from '@/lib/sheets';

/**
 * Supabase Database Webhook target (Database → Webhooks), for the delegates and print_jobs tables.
 * Add an HTTP header  x-webhook-secret: <SHEETS_WEBHOOK_SECRET>.
 */
export const POST = route(async (req: Request) => {
  if (!process.env.SHEETS_WEBHOOK_SECRET || req.headers.get('x-webhook-secret') !== process.env.SHEETS_WEBHOOK_SECRET) return fail('Unauthorized', 401);
  const body = await req.json();
  const eventId = body?.record?.event_id || body?.old_record?.event_id;
  if (!eventId) return json({ skipped: 'no event' });
  try { return json(await syncSoon(eventId)); } catch (e) { return json({ error: (e as Error).message }); }
});
