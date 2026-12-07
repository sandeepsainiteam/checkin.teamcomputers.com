import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

/** The commit this deployment was built from. Open copies of the app compare it with their own and reload when it changes. */
export function GET() {
  return NextResponse.json({ v: process.env.VERCEL_GIT_COMMIT_SHA || 'dev' }, { headers: { 'Cache-Control': 'no-store' } });
}
