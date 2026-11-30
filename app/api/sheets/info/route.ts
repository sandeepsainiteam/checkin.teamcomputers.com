import { json, requireStaff, route } from '@/lib/api';
import { serviceAccountEmail, sheetsConfigured } from '@/lib/sheets';

export const GET = route(async () => {
  await requireStaff();
  return json({ configured: sheetsConfigured(), email: serviceAccountEmail() });
});
