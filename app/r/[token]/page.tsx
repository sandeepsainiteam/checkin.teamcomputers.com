import { notFound } from 'next/navigation';
import { Logo } from '@/components/Brand';
import { revalidatePath } from 'next/cache';
import { supabaseAdmin } from '@/lib/supabase/server';
import { eventWhen, longDate, placeOf } from '@/lib/format';
import { sendApprovalRequest } from '@/lib/messaging';
import type { Delegate, EventRow } from '@/lib/types';

export const dynamic = 'force-dynamic';

async function load(token: string) {
  const sb = supabaseAdmin();
  const { data: d } = await sb.from('delegates').select('*').eq('token', token).maybeSingle();
  if (!d || d.source === 'walkin') return null;
  const { data: e } = await sb.from('events').select('*').eq('id', d.event_id).single();
  return { d: d as Delegate, e: e as EventRow };
}

async function submit(token: string, form: FormData) {
  'use server';
  const found = await load(token);
  if (!found || found.d.status !== 'invited') return;
  const s = (k: string) => String(form.get(k) || '').trim().slice(0, 200);
  const update = {
    name: s('name'), email: s('email').toLowerCase(), phone: s('phone'), company: s('company'), designation: s('designation'),
    extra: { ...(s('city') && { city: s('city') }), ...(s('diet') && { diet: s('diet') }) },
    status: 'pending', registered_at: new Date().toISOString(),
  };
  if (!update.name || !update.email || !update.phone || !update.company) return;
  const sb = supabaseAdmin();
  const { data } = await sb.from('delegates').update(update).eq('id', found.d.id).eq('status', 'invited').select('*').single();
  if (data) {
    const { data: approvers } = await sb.from('staff').select('email').eq('can_approve', true);
    await sendApprovalRequest(found.e, data as Delegate, (approvers || []).map((a) => a.email));
  }
  revalidatePath(`/r/${token}`);
}

export default async function Register({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const found = await load(token);
  if (!found) notFound();
  const { d, e } = found;
  const f = e.fields || {};
  const field = (name: keyof Delegate | 'city', label: string, type = 'text', value = '') => (
    <label className="f"><span>{label} *</span><input name={name} type={type} required defaultValue={value} autoComplete="on" /></label>
  );

  return (
    <main className="public">
      <div className="public-card">
        <div style={{ marginBottom: 14 }}><Logo height={40} /></div>
        <h1>{e.name}</h1>
        <p className="sub">{longDate(e.event_date)} · {eventWhen(e)}<br />{placeOf(e)}</p>
        {d.status === 'invited' ? (
          <form action={submit.bind(null, token)}>
            {field('name', 'Full name', 'text', d.name)}
            {field('email', 'Email', 'email', d.email)}
            {field('phone', 'Mobile (WhatsApp)', 'tel', d.phone)}
            {field('company', 'Company', 'text', d.company)}
            {f.designation && field('designation', 'Designation', 'text', d.designation)}
            {f.city && field('city', 'City', 'text', d.extra?.city || '')}
            {f.diet && (
              <label className="f"><span>Dietary preference</span>
                <select name="diet" defaultValue=""><option value="">No preference</option><option>Vegetarian</option><option>Vegan</option><option>Jain</option></select>
              </label>
            )}
            <button className="wide">Register</button>
          </form>
        ) : (
          <div className="card">
            <h2>{d.status === 'approved' ? 'You’re confirmed' : d.status === 'rejected' ? 'Registration closed' : `Thank you, ${d.name.split(' ')[0]}`}</h2>
            <p>
              {d.status === 'approved' && 'Your QR pass has been sent by email and WhatsApp.'}
              {d.status === 'rejected' && 'We’re unable to confirm a place for this event.'}
              {d.status === 'pending' && 'Your registration is pending approval. You’ll receive your QR pass by email and WhatsApp once it’s approved.'}
            </p>
            {d.status === 'approved' && <a className="btn" href={`/p/${d.token}`}>View my pass</a>}
          </div>
        )}
      </div>
    </main>
  );
}
