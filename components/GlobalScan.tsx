'use client';
import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { cleanScan } from '@/lib/format';

/**
 * USB scanners type the pass code plus Enter very fast. Catch that burst on ANY page and in ANY text box:
 * restore what the box held, close any open dialog, go to Check-in and check the person in.
 * (On the Check-in page itself the scanner box handles scans.)
 */
export function GlobalScan() {
  const router = useRouter();
  const path = usePathname();
  useEffect(() => {
    if (path === '/scan') return;
    let buf = '', last = 0, box: HTMLInputElement | HTMLTextAreaElement | null = null, before = '';
    const onKey = (e: KeyboardEvent) => {
      const now = performance.now();
      if (now - last > 60) { buf = ''; const a = document.activeElement; box = a instanceof HTMLInputElement || a instanceof HTMLTextAreaElement ? a : null; before = box?.value ?? ''; }
      last = now;
      if (e.key === 'Enter') {
        const code = cleanScan(buf);
        if (buf.length >= 10 && /^TC-?W?[A-Z0-9]{3,}-[A-Z0-9]{4,}$/.test(code)) {
          e.preventDefault(); e.stopPropagation();
          if (box) { const b = box; const v = before; setTimeout(() => { const set = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(b), 'value')?.set; set?.call(b, v); b.dispatchEvent(new Event('input', { bubbles: true })); }, 0); }
          document.querySelectorAll('dialog[open]').forEach((d) => (d as HTMLDialogElement).close());
          router.push(`/scan?code=${encodeURIComponent(code)}`);
        }
        buf = '';
        return;
      }
      if (e.key.length === 1) buf += e.key;
    };
    addEventListener('keydown', onKey, true);
    return () => removeEventListener('keydown', onKey, true);
  }, [path, router]);
  return null;
}
