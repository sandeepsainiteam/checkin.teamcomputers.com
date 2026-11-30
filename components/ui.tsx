'use client';
import { useEffect, useLayoutEffect, useRef } from 'react';
import { STATUS_LABEL, type Delegate, type PrintJob } from '@/lib/types';
import { clock } from '@/lib/format';

export function RegChip({ d }: { d: Delegate }) {
  return <span className={`chip c-${d.status}`}>{STATUS_LABEL[d.status]}</span>;
}

export function InChip({ d, tz }: { d: Delegate; tz: string }) {
  if (d.checked_in_at) return <span className="chip c-in">Checked In {clock(d.checked_in_at, tz)}</span>;
  if (d.status === 'approved') return <span className="chip c-invited">Yet to Check In</span>;
  return null;
}

export function WalkChip({ d }: { d: Delegate }) {
  if (d.source === 'form') return <span className="chip c-form">Google Form</span>;
  return d.source === 'walkin' ? <span className="chip c-walk">Walk-in</span> : null;
}

export function JobChip({ j }: { j?: PrintJob }) {
  if (!j) return null;
  const t = { queued: 'Badge queued', printing: 'Printing…', done: 'Badge printed', failed: 'Print failed' }[j.status];
  return <span className={`chip ${j.status === 'failed' ? 'c-rejected' : j.status === 'done' ? 'c-in' : 'c-pending'}`}>{t}</span>;
}

/** Shrinks text until it fits `lines` lines without overflowing sideways. */
function fit(el: HTMLElement, max: number, min: number, lines: number) {
  let s = max;
  el.style.fontSize = `${s}px`;
  while (s > min && (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > s * 1.12 * lines + 2)) {
    s -= 0.5;
    el.style.fontSize = `${s}px`;
  }
  return s;
}

/** The 2" × 1.5" badge, drawn at true size. Used for preview and browser printing. */
export function Badge({ name, company, className = '' }: { name: string; company: string; className?: string }) {
  const n = useRef<HTMLDivElement>(null), c = useRef<HTMLDivElement>(null), b = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!n.current || !c.current || !b.current) return;
    b.current.classList.remove('brk');
    let s = fit(n.current, 24, 9, 2);
    fit(c.current, Math.min(15, s - 3), 7, 2);
    if (n.current.scrollWidth > n.current.clientWidth + 1 || c.current.scrollWidth > c.current.clientWidth + 1) {
      b.current.classList.add('brk');
      s = fit(n.current, s, 8, 2);
      fit(c.current, Math.min(15, s - 3), 7, 2);
    }
  }, [name, company]);
  return (
    <div className={`badge ${className}`} ref={b}>
      <div className="bn" ref={n}>{name}</div>
      <div className="bc" ref={c}>{company}</div>
    </div>
  );
}

export function Dialog({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} onClose={onClose} onClick={(e) => e.target === ref.current && onClose()}>
      <div className="dh"><h2>{title}</h2><button className="ghost sm" onClick={onClose}>Close</button></div>
      <div className="db">{open && children}</div>
    </dialog>
  );
}

export async function api<T = unknown>(path: string, body: unknown): Promise<T> {
  const res = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data as T;
}

export const Empty = ({ children }: { children: React.ReactNode }) => <div className="empty">{children}</div>;
