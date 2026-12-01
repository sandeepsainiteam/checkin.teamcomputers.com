'use client';
import { createBrowserClient } from '@supabase/ssr';

/** Email links use the implicit flow so they open on any device. */
export function emailLinkClient() {
  return createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { flowType: 'implicit' } });
}
