'use client';
import { useState } from 'react';
import { supabaseBrowser } from '@/lib/supabase/client';
import type { CheckInResult } from '@/lib/types';
import { useData } from './Data';
import { Dialog } from './ui';

export function WalkInDialog({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone?: (name: string) => void }) {
  const { event, deskId, toast } = useData();
  const [busy, setBusy] = useState(false);
  return (
    <Dialog open={open} onClose={onClose} title="Walk-in registration">
      <form onSubmit={async (e) => {
        e.preventDefault();
        if (!event) return;
        const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
        setBusy(true);
        const { data, error } = await supabaseBrowser().rpc('walk_in', {
          p_event: event.id, p_desk: deskId, p_name: f.name, p_company: f.company,
          p_designation: f.designation, p_email: f.email, p_phone: f.phone,
        });
        setBusy(false);
        if (error) return toast(error.message);
        const r = data as CheckInResult;
        toast(`${f.name} checked in — badge printing`);
        if (r.result === 'checked_in') onDone?.(r.delegate.name);
        onClose();
      }}>
        <label className="f"><span>Full name *</span><input name="name" required autoComplete="off" /></label>
        <label className="f"><span>Company *</span><input name="company" required autoComplete="off" /></label>
        <label className="f"><span>Designation</span><input name="designation" autoComplete="off" /></label>
        <label className="f"><span>Email</span><input name="email" type="email" autoComplete="off" /></label>
        <label className="f"><span>Mobile</span><input name="phone" type="tel" autoComplete="off" /></label>
        <button className="wide" disabled={busy}>{busy ? 'Checking in…' : 'Check in & print badge'}</button>
      </form>
    </Dialog>
  );
}
