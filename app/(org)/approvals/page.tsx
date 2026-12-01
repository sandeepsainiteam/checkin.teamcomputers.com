'use client';
import { useState } from 'react';
import { useData } from '@/components/Data';
import { DelegateDetail, RejectForm } from '@/components/DelegateDetail';
import { api, Empty, RegChip } from '@/components/ui';
import { WaQueue } from '@/components/WaQueue';
import { dayClock, nameOf } from '@/lib/format';

export default function Approvals() {
  const { me, event, delegates, toast } = useData();
  const [rejectId, setRejectId] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  if (!event) return null;
  const pending = delegates.filter((d) => d.status === 'pending').sort((a, b) => (a.registered_at || '').localeCompare(b.registered_at || ''));
  const decided = delegates.filter((d) => d.decided_at && d.source !== 'walkin').sort((a, b) => b.decided_at!.localeCompare(a.decided_at!)).slice(0, 20);

  const approve = async (id: string) => {
    setBusy(id);
    try { await api('/api/decide', { id, approve: true }); toast('Approved — QR pass sent'); }
    catch (e) { toast((e as Error).message); } finally { setBusy(null); }
  };

  return (
    <section className="band">
      <h1>Approvals</h1>
      <p className="sub">Either approver can decide; the first decision is final.{!me?.can_approve && ' You can view only.'}</p>
      <WaQueue kinds={['confirmation']} />
      <div className="grid2">
        <div>
          <h2>Pending Approval ({pending.length})</h2>
          {pending.length ? pending.map((d) => (
            <div key={d.id} className="card" style={{ marginBottom: 10 }}>
              <b className="ap-l">{d.name}</b>
              <span className="ap-l">{d.designation || '—'}</span>
              <b className="ap-l">{d.company || '—'}</b>
              <div className="small">{d.email} · {d.phone} · registered {dayClock(d.registered_at, event.tz)}</div>
              {rejectId === d.id ? <div style={{ marginTop: 12 }}><RejectForm d={d} onDone={() => setRejectId(null)} /></div> : (
                <div className="row" style={{ marginTop: 12 }}>
                  <button className="yes" disabled={!me?.can_approve || busy === d.id} onClick={() => approve(d.id)}>{busy === d.id ? 'Approving…' : 'Approve'}</button>
                  <button className="ghost" disabled={!me?.can_approve} onClick={() => setRejectId(d.id)}>Reject…</button>
                </div>
              )}
            </div>
          )) : <Empty>Nothing waiting. New registrations land here.</Empty>}
        </div>
        <div>
          <h2>Recent decisions</h2>
          <table className="stack"><thead><tr><th>Delegate</th><th>Decision</th><th>By</th></tr></thead><tbody>
            {decided.map((d) => (
              <tr key={d.id} className="click" onClick={() => setOpenId(d.id)}>
                <td><b className="ap-s">{d.name}</b><span className="ap-s">{d.designation || '—'}</span><b className="ap-s">{d.company || '—'}</b></td>
                <td><RegChip d={d} />{d.reason && <div className="small">{d.reason}{d.reason_note ? `: ${d.reason_note}` : ''}</div>}</td>
                <td>{nameOf(d.decided_by)}<div className="small">{dayClock(d.decided_at, event.tz)}</div></td>
              </tr>
            ))}
            {!decided.length && <tr><td colSpan={3} className="small">No decisions yet.</td></tr>}
          </tbody></table>
        </div>
      </div>
      <DelegateDetail d={delegates.find((d) => d.id === openId) || null} onClose={() => setOpenId(null)} />
    </section>
  );
}
