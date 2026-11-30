import { json, fail, requireStaff, route } from '@/lib/api';
import { syncEventToSheet } from '@/lib/sheets';

export const POST = route(async (req: Request) => {
  await requireStaff();
  const { eventId } = await req.json();
  try { return json(await syncEventToSheet(eventId)); } catch (e) { return fail((e as Error).message, 502); }
});
