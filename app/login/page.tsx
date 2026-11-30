'use client';
import { useState } from 'react';
import { supabaseBrowser } from '@/lib/supabase/client';
import { Logo } from '@/components/Brand';

export default function Login() {
  const [email, setEmail] = useState('');
  const [msg, setMsg] = useState('');
  const next = typeof window !== 'undefined' ? new URLSearchParams(location.search).get('next') || '/' : '/';
  const redirectTo = () => `${location.origin}/auth/callback?next=${encodeURIComponent(next)}`;

  const microsoft = () =>
    supabaseBrowser().auth.signInWithOAuth({ provider: 'azure', options: { scopes: 'email openid profile', redirectTo: redirectTo() } });

  const magic = async (e: React.FormEvent) => {
    e.preventDefault();
    const { error } = await supabaseBrowser().auth.signInWithOtp({ email: email.trim().toLowerCase(), options: { emailRedirectTo: redirectTo(), shouldCreateUser: true } });
    setMsg(error ? error.message : `Check ${email} for a sign-in link.`);
  };

  return (
    <main className="login">
      <div className="login-card">
        <Logo height={34} /><div className="small" style={{ margin: "6px 0 18px", fontWeight: 600 }}>Delegate Boarding</div>
        <h1>Organizer sign-in</h1>
        <p className="sub">For Team Computers event staff.</p>
        <button className="wide" onClick={microsoft}>Sign in with Microsoft</button>
        <div className="or">or get a link by email</div>
        <form onSubmit={magic}>
          <input type="email" required placeholder="you@teamcomputers.com" value={email} onChange={(e) => setEmail(e.target.value)} />
          <button className="ghost wide" style={{ marginTop: 10 }}>Email me a link</button>
        </form>
        {msg && <p className="small" style={{ marginTop: 12 }}>{msg}</p>}
      </div>
    </main>
  );
}
