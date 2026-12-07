'use client';
import { useEffect, useState } from 'react';
import { supabaseBrowser } from '@/lib/supabase/client';
import { dayClock, nameOf, registerLink, passLink } from '@/lib/format';
import { REJECT_REASONS, STATUS_LABEL, type Delegate, type MessageRow, type RejectReason } from '@/lib/types';
import { useData } from './Data';
import { LEVELS, autoLevel } from '@/lib/level';
import { companyFacts, inr } from '@/lib/companies';
import { useCheckIn } from './checkin';
import { WaSendButton } from './WaQueue';
import { PeriPagePrintButton } from './PeriPage';
import { api, Dialog, InChip, JobChip, RegChip, WalkChip } from './ui';

export function DelegateDetail({ d, onClose }: { d: Delegate | null; onClose: () => void }) {
  const { me, event, jobs, toast } = useData();
  const { checkIn, queueBadge } = useCheckIn();
  const [msgs, setMsgs] = useState<MessageRow[]>([]);
  const [rejecting, setRejecting] = useState(false);
  const [resendTo, setResendTo] = useState('');
  const [sending, setSending] = useState(false);
  useEffect(() => {
    setRejecting(false);
    setResendTo(d?.email || '');
    if (!d) return;
    supabaseBrowser().from('messages').select('*').eq('delegate_id', d.id).order('created_at', { ascending: false }).then(({ data }) => setMsgs((data || []) as MessageRow[]));
  }, [d]);
  if (!d || !event) return <Dialog open={false} onClose={onClose} title="">{null}</Dialog>;
  const tz = event.tz;
  const myJobs = jobs.filter((j) => j.delegate_id === d.id);
  const last = myJobs[0];
  const printed = myJobs.filter((j) => j.status === 'done').length;
  const copy = async (t: string) => { try { await navigator.clipboard.writeText(t); toast('Link copied'); } catch { toast(t); } };

  return (
    <Dialog open={!!d} onClose={onClose} title={d.name}>
      <div className="row" style={{ marginBottom: 12 }}><RegChip d={d} /><InChip d={d} tz={tz} /><WalkChip d={d} /><JobChip j={last} /></div>
      <dl className="kv">
        <dt>Company</dt><dd>{d.company || '—'}</dd>
        <dt>Designation</dt><dd>{d.designation || '—'}</dd>
        {(() => { const f = companyFacts(d.company); return <>
          <dt>India revenue</dt><dd>{f?.revenueCr != null ? `₹${inr(f.revenueCr)} Cr` : <span className="small">Not looked up yet</span>}</dd>
          <dt>India employees</dt><dd>{f?.employees != null ? inr(f.employees) : <span className="small">Not looked up yet</span>}</dd>
          <dt>Industry</dt><dd>{f?.industry || <span className="small">Not looked up yet</span>}</dd>
        </>; })()}
        <dt>Level</dt><dd>
          <select value={d.level_override || ''} style={{ minHeight: 36, padding: '4px 8px', width: 'auto' }}
            onChange={async (e) => {
              const v = e.target.value || null;
              const { error } = await supabaseBrowser().from('delegates').update({ level_override: v }).eq('id', d.id);
              toast(error ? error.message : v ? `Level set to ${v}` : 'Level back to automatic');
            }}>
            <option value="">Automatic: {autoLevel(d.designation) || 'Not given'}</option>
            {LEVELS.map((l) => <option key={l} value={l}>{l}</option>)}
          </select>
        </dd>
        <dt>Email</dt><dd>{d.email || '—'}</dd>
        <dt>Mobile</dt><dd>{d.phone || '—'}</dd>
        {d.extra?.sheet && <><dt>Source sheet</dt><dd>{d.extra.sheet}</dd></>}
        {d.extra?.city && <><dt>City</dt><dd>{d.extra.city}</dd></>}
        {d.extra?.type && <><dt>Type</dt><dd>{d.extra.type}</dd></>}
        {d.extra?.linkedin && <><dt>LinkedIn</dt><dd><a href={/^https?:/.test(d.extra.linkedin) ? d.extra.linkedin : `https://${d.extra.linkedin}`} target="_blank" rel="noopener">Profile</a></dd></>}
        {d.extra?.remarks && <><dt>Remarks</dt><dd>{d.extra.remarks}</dd></>}
        {d.decided_by && <><dt>Decision</dt><dd>{STATUS_LABEL[d.status]} by {nameOf(d.decided_by)}<div className="small">{dayClock(d.decided_at, tz)} · {d.decided_by}</div></dd></>}
        {d.reason && <><dt>Reason</dt><dd>{d.reason}{d.reason_note ? ` — ${d.reason_note}` : ''}</dd></>}
        {d.checked_in_at && <><dt>Checked in</dt><dd>{dayClock(d.checked_in_at, tz)} · {d.check_in_method}{d.checked_in_by && <div className="small">by {nameOf(d.checked_in_by)}</div>}</dd></>}
        {d.qr && <><dt>QR code</dt><dd><code>{d.qr}</code></dd></>}
        <dt>Badges printed</dt><dd>{printed}{last?.status === 'failed' && <span style={{ color: 'var(--bad)' }}> · last attempt failed: {last.error}</span>}</dd>
      </dl>

      <div className="row" style={{ margin: '16px 0' }}>
        {d.status === 'pending' && me?.can_approve && !rejecting && <>
          <button className="yes" onClick={async () => { try { await api('/api/decide', { id: d.id, approve: true }); toast('Approved — QR pass sent'); onClose(); } catch (e) { toast((e as Error).message); } }}>Approve</button>
          <button className="ghost" onClick={() => setRejecting(true)}>Reject…</button>
        </>}
        {d.status === 'approved' && !d.checked_in_at && me?.can_checkin && d.qr &&
          <button onClick={async () => { const r = await checkIn(d.qr!, 'lookup'); toast(r ? r.title : 'Try again'); onClose(); }}>Check in</button>}
        {d.checked_in_at && me?.can_checkin && (last?.status === 'failed'
          ? <button onClick={() => queueBadge(d, 'retry')}>Retry print</button>
          : <button className="ghost" onClick={() => queueBadge(d, 'reprint')}>Reprint Badge</button>)}
        {d.checked_in_at && me?.can_checkin && <PeriPagePrintButton name={d.name} company={d.company} className="ghost" />}
        {d.source !== 'walkin' && d.status === 'invited' && <button className="ghost sm" onClick={() => copy(registerLink(d))}>Copy registration link</button>}
        {d.qr && d.status === 'approved' && <a className="btn ghost sm" href={passLink(d)} target="_blank" rel="noopener">QR pass</a>}
      </div>

      {rejecting && <RejectForm d={d} onDone={onClose} />}

      {d.status === 'approved' && d.qr && (
        <form className="card" style={{ marginBottom: 16 }} onSubmit={async (e) => {
          e.preventDefault(); setSending(true);
          try { const r = await api<{ to: string }>('/api/resend', { id: d.id, email: resendTo }); toast(`QR pass sent again to ${r.to}`); }
          catch (err) { toast((err as Error).message); } finally { setSending(false); }
        }}>
          <h3 style={{ marginTop: 0 }}>Send QR pass again</h3>
          <label className="f"><span>Email</span><input type="email" required value={resendTo} onChange={(e) => setResendTo(e.target.value)} /></label>
          <button disabled={sending}>{sending ? 'Sending…' : 'Send QR pass'}</button>
        </form>
      )}

      <h3>Messages</h3>
      <ul className="log">
        {msgs.length ? msgs.map((m) => (
          <li key={m.id}><time>{dayClock(m.created_at, tz)}</time><div><b>{m.kind.replace('_', ' ')}</b> · {m.channel} → {m.recipient}
            <div className="small">{m.status === 'sent' ? 'Sent' : m.status === 'logged' ? (m.channel === 'whatsapp' ? 'Ready to send from your WhatsApp' : 'Not sent: email not set up yet') : `Failed: ${m.error}`}</div>
            {m.status === 'logged' && m.channel === 'whatsapp' && <div style={{ marginTop: 6 }}><WaSendButton m={m} onSent={() => setMsgs((l) => l.map((x) => x.id === m.id ? { ...x, status: 'sent' } : x))} /></div>}</div></li>
        )) : <li className="small">No messages yet.</li>}
      </ul>
    </Dialog>
  );
}

export function RejectForm({ d, onDone }: { d: Delegate; onDone: () => void }) {
  const { toast } = useData();
  const [reason, setReason] = useState<RejectReason | ''>('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <form className="card" style={{ marginBottom: 16 }} onSubmit={async (e) => {
      e.preventDefault();
      if (!reason) return toast('Choose a reason');
      if (reason === 'Other' && !note.trim()) return toast('Add details for “Other”');
      setBusy(true);
      try { await api('/api/decide', { id: d.id, approve: false, reason, note }); toast('Rejected — reason recorded'); onDone(); }
      catch (err) { toast((err as Error).message); } finally { setBusy(false); }
    }}>
      <h3>Reason for rejecting {d.name}</h3>
      {REJECT_REASONS.map((r) => <label key={r} className="chk"><input type="radio" name="reason" checked={reason === r} onChange={() => setReason(r)} /> {r}</label>)}
      <label className="f" style={{ marginTop: 8 }}><span>Details{reason === 'Other' ? ' (required)' : ''}</span><input value={note} onChange={(e) => setNote(e.target.value)} /></label>
      <button className="warn" disabled={busy}>Reject registration</button>
    </form>
  );
}
