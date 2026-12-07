'use client';
import { useEffect, useMemo, useState } from 'react';
import { EventTabs } from '@/components/EventTabs';
import { useData } from '@/components/Data';
import { DelegateDetail } from '@/components/DelegateDetail';
import { WalkInDialog } from '@/components/WalkIn';
import { PeriPagePrintButton } from '@/components/PeriPage';
import { useCheckIn } from '@/components/checkin';
import type { Delegate } from '@/lib/types';
import { InChip, JobChip, RegChip, WalkChip } from '@/components/ui';
import { LEVELS, levelOf } from '@/lib/level';

export default function Delegates() {
  const { me, event, delegates, jobs, toast } = useData();
  const { checkIn } = useCheckIn();
  const ciBtn = (d: Delegate) => !me?.can_checkin || d.status !== 'approved' ? null
    : d.checked_in_at
      ? <span onClick={(e) => e.stopPropagation()}><PeriPagePrintButton name={d.name} company={d.company || ''} className="ghost sm" label="Name slip" /></span>
      : d.qr ? <button className="yes sm" onClick={async (e) => { e.stopPropagation(); const r = await checkIn(d.qr!, 'lookup'); if (r) toast(r.kind === 'ok' ? `${d.name} checked in` : r.title); }}>Check-in</button> : null;
  const [q, setQ] = useState('');
  const [reg, setReg] = useState('all');
  const [chk, setChk] = useState('all');
  const [lvl, setLvl] = useState<string>('All');
  const [openId, setOpenId] = useState<string | null>(null);
  const [walk, setWalk] = useState(false);
  useEffect(() => {
    const p = new URLSearchParams(location.search);
    if (p.get('reg')) setReg(p.get('reg')!);
    if (p.get('chk')) setChk(p.get('chk')!);
  }, []);

  const base = useMemo(() => {
    const s = q.trim().toLowerCase();
    return delegates.filter((d) =>
      (!s || `${d.name} ${d.company} ${d.designation}`.toLowerCase().includes(s)) &&
      (reg === 'all' || (reg === 'walkin' ? d.source === 'walkin' : d.status === reg)) &&
      (chk === 'all' || (chk === 'in' ? !!d.checked_in_at : d.status === 'approved' && !d.checked_in_at)),
    );
  }, [delegates, q, reg, chk]);
  const order = (d: (typeof delegates)[number]) => { const i = (LEVELS as readonly string[]).indexOf(levelOf(d)); return i < 0 ? 9 : i; };
  const list = useMemo(() => base.filter((d) => lvl === 'All' || levelOf(d) === lvl)
    .sort((a, b) => order(a) - order(b) || a.name.localeCompare(b.name)), [base, lvl]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!event) return null;

  return (
    <section className="band">
      <div className="row between"><h1>Delegates</h1>{me?.can_checkin && <button onClick={() => setWalk(true)}>+ Walk-in</button>}</div>
      <EventTabs kind="approved" />
      <p className="sub">{list.length} of {delegates.length} shown</p>
      <div className="pills" role="tablist">
        {['All', ...LEVELS].map((k) => (
          <button key={k} role="tab" aria-selected={lvl === k} className={lvl === k ? 'on' : ''} onClick={() => setLvl(k)}>
            {k}<span>{base.filter((d) => k === 'All' || levelOf(d) === k).length}</span>
          </button>
        ))}
      </div>
      <div className="row" style={{ marginBottom: 14 }}>
        <input placeholder="Search name, company or designation" value={q} onChange={(e) => setQ(e.target.value)} style={{ flex: '2 1 220px' }} />
        <select value={reg} onChange={(e) => setReg(e.target.value)} style={{ flex: '1 1 150px' }}>
          <option value="all">All registrations</option><option value="invited">Invited</option><option value="pending">Pending Approval</option>
          <option value="approved">Approved</option><option value="rejected">Rejected</option><option value="walkin">Walk-ins</option>
        </select>
        <select value={chk} onChange={(e) => setChk(e.target.value)} style={{ flex: '1 1 150px' }}>
          <option value="all">Any check-in</option><option value="in">Checked In</option><option value="out">Yet to Check In</option>
        </select>
      </div>
      <div className="scroll"><table className="stack dtable">
        <thead><tr><th>Company Name</th><th>Name</th><th>Designation</th><th>Level</th><th>Mobile</th><th>Approval</th><th>Check-in</th></tr></thead>
        <tbody>
          {list.map((d) => {
            const lv = levelOf(d);
            const lastJob = jobs.find((j) => j.delegate_id === d.id);
            return (
              <tr key={d.id} className="click" onClick={() => setOpenId(d.id)}>
                <td>{d.company || '—'}</td>
                <td><b>{d.name}</b> <WalkChip d={d} /></td>
                <td>{d.designation || '—'}</td>
                <td><span className={`lv lv-${lv.replace(' ', '')}`}>{lv}</span>{d.level_override && <span className="small"> (set)</span>}</td>
                <td style={{ whiteSpace: 'nowrap' }}>{d.phone || '—'}</td>
                <td><RegChip d={d} /></td>
                <td><InChip d={d} tz={event.tz} />{lastJob?.status === 'failed' && <JobChip j={lastJob} />} {ciBtn(d)}</td>
              </tr>
            );
          })}
          {!list.length && <tr><td colSpan={7} className="empty">No delegates match these filters.</td></tr>}
        </tbody>
      </table></div>
      <ul className="dlist">
        {list.map((d) => {
          const lv = levelOf(d);
          return (
            <li key={d.id} onClick={() => setOpenId(d.id)}>
              <div className="dl-co">{d.company || '—'}</div>
              <div className="dl-top"><b className="dl-name">{d.name}</b><span className={`lv lv-${lv.replace(' ', '')}`}>{lv}</span></div>
              <div className="dl-des">{d.designation || '—'}</div>
              <div className="dl-meta">{d.phone && <span className="dl-ph">{d.phone}</span>}<RegChip d={d} /><InChip d={d} tz={event.tz} /><WalkChip d={d} /></div>
              {ciBtn(d) && <div className="dl-act">{ciBtn(d)}</div>}
            </li>
          );
        })}
        {!list.length && <li className="empty">No delegates match these filters.</li>}
      </ul>
      <DelegateDetail d={delegates.find((d) => d.id === openId) || null} onClose={() => setOpenId(null)} />
      <WalkInDialog open={walk} onClose={() => setWalk(false)} />
    </section>
  );
}
