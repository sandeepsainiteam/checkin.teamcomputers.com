'use client';
import { useEffect } from 'react';

const BUILT = process.env.NEXT_PUBLIC_BUILD_SHA || 'dev';

/** Reload into the newest version: on start, whenever the app comes back to the screen, and every 2 minutes. Never interrupts typing in a form. */
export function AutoUpdate() {
  useEffect(() => {
    if (BUILT === 'dev') return;
    let busy = false;
    const check = async () => {
      if (busy || document.hidden) return;
      busy = true;
      try {
        const r = await fetch('/api/version', { cache: 'no-store' });
        const { v } = await r.json();
        const typing = document.activeElement instanceof HTMLInputElement || document.activeElement instanceof HTMLTextAreaElement || !!document.querySelector('dialog[open]');
        if (v && v !== 'dev' && v !== BUILT && !typing) location.reload();
      } catch { /* offline: try later */ } finally { busy = false; }
    };
    check();
    const t = setInterval(check, 120e3);
    document.addEventListener('visibilitychange', check);
    addEventListener('focus', check);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', check); removeEventListener('focus', check); };
  }, []);
  return null;
}
