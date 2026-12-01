'use client';
import { useEffect, useState } from 'react';
import { supabaseBrowser } from '@/lib/supabase/client';

/**
 * Landing page for email sign-in links. Works on any device: the link carries the session in the
 * address (#access_token=…), so it does not depend on the browser that asked for the email.
 * Also accepts ?code=… (same-browser links) and ?token_hash=… (custom email templates).
 */
export default function Confirm() {
  const [msg, setMsg] = useState('Signing you in…');
  useEffect(() => {
    (async () => {
      const url = new URL(location.href);
      const next = url.searchParams.get('next') || '/';
      const go = () => location.replace(next.startsWith('/') ? next : '/');
      const sb = supabaseBrowser();
      const hash = new URLSearchParams(url.hash.slice(1));
      const err = hash.get('error_description') || url.searchParams.get('error_description');
      if (err) return setMsg(`${err}. Go back and ask for a new sign-in email.`);
      const access_token = hash.get('access_token'), refresh_token = hash.get('refresh_token');
      if (access_token && refresh_token) {
        const { error } = await sb.auth.setSession({ access_token, refresh_token });
        return error ? setMsg('This sign-in link has expired. Ask for a new one.') : go();
      }
      const token_hash = url.searchParams.get('token_hash'), type = url.searchParams.get('type');
      if (token_hash) {
        const { error } = await sb.auth.verifyOtp({ token_hash, type: (type as 'email') || 'email' });
        return error ? setMsg('This sign-in link has expired. Ask for a new one.') : go();
      }
      const code = url.searchParams.get('code');
      if (code) {
        const { error } = await sb.auth.exchangeCodeForSession(code);
        return error ? setMsg('Open the sign-in link on the same phone or computer where you asked for it, or ask for a new one.') : go();
      }
      const { data } = await sb.auth.getSession();
      return data.session ? go() : setMsg('This sign-in link is incomplete. Ask for a new one.');
    })();
  }, []);
  return (
    <main className="login"><div className="login-card"><h1>Sign-in</h1><p className="sub">{msg}</p>
      <a className="btn ghost wide" href="/login" style={{ marginTop: 12 }}>Back to sign-in</a></div></main>
  );
}

