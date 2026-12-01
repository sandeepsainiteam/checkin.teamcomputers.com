'use client';
import { useState } from 'react';
import { supabaseBrowser } from '@/lib/supabase/client';
import { emailLinkClient } from '@/lib/supabase/emailLink';
import { useEffect } from 'react';
import { Logo } from '@/components/Brand';

export default function Login() {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const next = typeof window !== 'undefined' ? new URLSearchParams(location.search).get('next') || '/' : '/';
  const sb = supabaseBrowser();
  const [googleOn, setGoogleOn] = useState(false);
  useEffect(() => {
    // Show the Google button only when Google sign-in is switched on in Supabase.
    fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/settings`, { headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY! } })
      .then((r) => r.json()).then((s) => setGoogleOn(!!s?.external?.google)).catch(() => {});
  }, []);

  const google = () =>
    sb.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${location.origin}/auth/callback?next=${encodeURIComponent(next)}`,
        queryParams: { hd: 'teamcomputers.com', prompt: 'select_account' }, // suggests company accounts only
      },
    });

  const sendCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setMsg('');
    const { error } = await emailLinkClient().auth.signInWithOtp({
      email: email.trim().toLowerCase(),
      options: { shouldCreateUser: true, emailRedirectTo: `${location.origin}/auth/confirm?next=${encodeURIComponent(next)}` },
    });
    setBusy(false);
    if (error) return setMsg(error.message);
    setSent(true); setMsg(`Check ${email.trim()} and tap the sign-in link in the email. It works on any phone or computer. If the email shows a 6-digit code, you can type it here instead.`);
  };

  const verify = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setMsg('');
    const { error } = await sb.auth.verifyOtp({ email: email.trim().toLowerCase(), token: code.trim(), type: 'email' });
    setBusy(false);
    if (error) return setMsg('That code didn’t work. Check it, or send a new one.');
    location.href = next;
  };

  return (
    <main className="login">
      <div className="login-card">
        <div style={{ marginBottom: 20 }}><Logo height={52} /></div>
        <h1>Organizer sign-in</h1>
        <p className="sub">For Team Computers event staff.</p>
        {googleOn && <>
          <button className="wide google" onClick={google}>
            Sign in with Google
          </button>
          <div className="or">or sign in with your email</div>
        </>}
        {!sent ? (
          <form onSubmit={sendCode}>
            <input type="email" required autoComplete="email" placeholder="you@teamcomputers.com" value={email} onChange={(e) => setEmail(e.target.value)} />
            <button className="ghost wide" style={{ marginTop: 10 }} disabled={busy}>{busy ? 'Sending…' : 'Email me a sign-in link'}</button>
          </form>
        ) : (
          <form onSubmit={verify}>
            <input inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required placeholder="6-digit code"
              value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} style={{ letterSpacing: '.3em', textAlign: 'center', fontSize: 22 }} />
            <button className="wide" style={{ marginTop: 10 }} disabled={busy || code.length !== 6}>{busy ? 'Checking…' : 'Sign in'}</button>
            <button type="button" className="ghost sm wide" style={{ marginTop: 8 }} onClick={() => { setSent(false); setCode(''); setMsg(''); }}>Use a different email</button>
          </form>
        )}
        {msg && <p className="small" style={{ marginTop: 12 }}>{msg}</p>}
      </div>
    </main>
  );
}
