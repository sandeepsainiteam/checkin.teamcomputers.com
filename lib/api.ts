import 'server-only';
import { NextResponse } from 'next/server';
import { currentStaff, supabaseAdmin } from './supabase/server';
import type { Delegate, EventRow } from './types';

export const json = (data: unknown, status = 200) => NextResponse.json(data, { status });
export const fail = (message: string, status = 400) => NextResponse.json({ error: message }, { status });

export async function requireStaff() {
  const s = await currentStaff();
  if (!s) throw fail('Sign in as a Team Computers organizer', 401);
  return s;
}

export async function loadEvent(id: string) {
  const { data, error } = await supabaseAdmin().from('events').select('*').eq('id', id).single();
  if (error || !data) throw fail('Event not found', 404);
  return data as EventRow;
}

export async function loadDelegate(id: string) {
  const { data, error } = await supabaseAdmin().from('delegates').select('*').eq('id', id).single();
  if (error || !data) throw fail('Delegate not found', 404);
  return data as Delegate;
}

/** Wrap a route so thrown NextResponses become the response. */
export function route<A extends unknown[]>(fn: (...a: A) => Promise<Response>) {
  return async (...a: A) => {
    try { return await fn(...a); } catch (e) {
      if (e instanceof Response) return e;
      console.error(e);
      return fail(e instanceof Error ? e.message : 'Something went wrong', 500);
    }
  };
}
