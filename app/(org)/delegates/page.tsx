'use client';
import { useMemo, useState } from 'react';
import { useData } from '@/components/Data';
import { DelegateDetail } from '@/components/DelegateDetail';
import { WalkInDialog } from '@/components/WalkIn';
import { InChip, JobChip, RegChip, WalkChip } from '@/components/ui';

export default function Delegates() {
  const { me, event, delegates, jobs } = useData();
  const [q, setQ] = useState('');
  const [reg, setReg] = useState('all');
  const [chk, setChk] = useState('all');
  const [openId, setOpenId] = useState<string | null>(null);
  const [walk, setWalk] = useState(false);

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return delegates.filter((d) =>
      (!s || `${d.name} ${d.company}`.toLowerCase().includes(s)) &&
      (reg === 'all' || (reg === 'walkin' ? d.source === 'walkin' : d.status === reg)) &&
      (chk === 'all' || (chk === 'in' ? !!d.checked_in_at : d.status === 'approved' && !d.checked_in_at)),
    );
  }, [delegates, q, reg, chk]);
  if (!event) return null;

  return (
    <section className="band">
      <div className="row between"><h1>Delegates</h1>{me?.can_checkin && <button onClick={() => setWalk(true)}>+ Walk-in</button>}</div>
      <p className="sub">{list.length} of {delegates.length} shown</p>
      <div className="row" style={{ marginBottom: 14 }}>
        <input placeholder="Search name or company" value={q} onChange={(e) => setQ(e.target.value)} style={{ flex: '2 1 220px' }} />
        <select value={reg} onChange={(e) => setReg(e.target.value)} style={{ flex: '1 1 150px' }}>
          <option value="all">All registrations</option><option value="invited">Invited</option><option value="pending">Pending Approval</option>
          <option value="approved">Approved</option><option value="rejected">Rejected</option><option value="walkin">Walk-ins</option>
        </select>
        <select value={chk} onChange={(e) => setChk(e.target.value)} style={{ flex: '1 1 150px' }}>
          <option value="all">Any check-in</option><option value="in">Checked In</option><option value="out">Yet to Check In</option>
        </select>
      </div>
      <table className="stack">
        <thead><tr><th>Name</th><th>Company</th><th>Registration</th><th>Check-in</th></tr></thead>
        <tbody>
          {list.map((d) => (
            <tr key={d.id} className="click" onClick={() => setOpenId(d.id)}>
              <td><b>{d.name}</b> <WalkChip d={d} />{d.designation && <div className="small">{d.designation}</div>}</td>
              <td>{d.company}</td>
              <td><RegChip d={d} /></td>
              <td><InChip d={d} tz={event.tz} />{jobs.find((j) => j.delegate_id === d.id)?.status === 'failed' && <JobChip j={jobs.find((j) => j.delegate_id === d.id)} />}</td>
            </tr>
          ))}
          {!list.length && <tr><td colSpan={4} className="empty">No delegates match these filters.</td></tr>}
        </tbody>
      </table>
      <DelegateDetail d={delegates.find((d) => d.id === openId) || null} onClose={() => setOpenId(null)} />
      <WalkInDialog open={walk} onClose={() => setWalk(false)} />
    </section>
  );
}
