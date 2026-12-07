'use client';
import { useState } from 'react';
import { useData } from './Data';
import { Dialog, RegChip } from './ui';
import { supabaseBrowser } from '@/lib/supabase/client';
import { registerLink } from '@/lib/format';
import { STATUS_LABEL, type Delegate } from '@/lib/types';

type Form = { name: string; email: string; phone: string; company: string; designation: string };
const BLANK: Form = { name: '', email: '', phone: '', company: '', designation: '' };

/** Invitees with tick boxes, Edit / Delete, + Add invitee (duplicate email refused inside the form) and paste-many. */
export function InviteList({ invitees, selected, setSelected }: { invitees: Delegate[]; selected: Set<string>; setSelected: (s: Set<string>) => void }) {
  const { event, toast, reload } = useData();
  const [edit, setEdit] = useState<Delegate | 'new' | null>(null);
  const [f, setF] = useState<Form>(BLANK);
  const [err, setErr] = useState('');
  const [del, setDel] = useState<Delegate | null>(null);
  const [rows, setRows] = useState('');
  if (!event) return null;
  const notYet = invitees.filter((d) => d.status === 'invited' && !d.invited_at);
  const toggle = (id: string) => { const s = new Set(selected); if (s.has(id)) s.delete(id); else s.add(id); setSelected(s); };

  const open = (d: Delegate | 'new') => {
    setErr(''); setEdit(d);
    setF(d === 'new' ? BLANK : { name: d.name, email: d.email || '', phone: d.phone || '', company: d.company || '', designation: d.designation || '' });
  };
  const save = async () => {
    const email = f.email.trim().toLowerCase();
    if (!f.name.trim()) return setErr('Name is required.');
    const dup = email && invitees.find((x) => (x.email || '').toLowerCase() === email && (edit === 'new' || x.id !== edit!.id));
    if (dup) return setErr(`${email} is already on this event as ${dup.name} (${STATUS_LABEL[dup.status]}). Use a different email, or edit ${dup.name} instead.`);
    const row = { name: f.name.trim(), email, phone: f.phone.trim(), company: f.company.trim(), designation: f.designation.trim() };
    const sb = supabaseBrowser();
    const { error } = edit === 'new'
      ? await sb.from('delegates').insert({ ...row, event_id: event.id, status: 'invited', source: 'invite' })
      : await sb.from('delegates').update(row).eq('id', (edit as Delegate).id);
    if (error) return setErr(error.message);
    toast(edit === 'new' ? `${row.name} added` : `${row.name} updated`); setEdit(null); reload();
  };
  const remove = async () => {
    if (!del) return;
    const { error } = await supabaseBrowser().from('delegates').delete().eq('id', del.id);
    if (error) toast(error.message); else { toast(`${del.name} deleted`); const s = new Set(selected); s.delete(del.id); setSelected(s); }
    setDel(null); reload();
  };
  const addMany = async () => {
    const have = new Set(invitees.map((d) => (d.email || '').toLowerCase()).filter(Boolean));
    const list = rows.split('\n').map((l) => l.split(',').map((s) => s.trim())).filter((p) => p[0])
      .map(([name, company = '', email = '', phone = '']) => ({ event_id: event.id, name, company, email: email.toLowerCase(), phone, status: 'invited', source: 'invite' }));
    const fresh = list.filter((r) => !r.email || !have.has(r.email));
    if (!fresh.length) return toast(list.length ? 'Everyone in that list is already on this event' : 'Paste at least one line');
    const { error } = await supabaseBrowser().from('delegates').insert(fresh);
    if (error) return toast(error.message);
    setRows(''); toast(`${fresh.length} invitee(s) added${list.length > fresh.length ? `, ${list.length - fresh.length} already on the list` : ''}`); reload();
  };

  return (
    <>
      <div className="row between" style={{ alignItems: 'center' }}><h2 style={{ margin: 0 }}>Invitees</h2><button className="ghost sm" onClick={() => open('new')}>+ Add invitee</button></div>
      <div className="inv-tools">
        <label className="chk inv-all"><input type="checkbox" checked={invitees.length > 0 && invitees.every((d) => selected.has(d.id))} onChange={(e) => setSelected(new Set(e.target.checked ? invitees.map((d) => d.id) : []))} /> Select all</label>
        <button className="ghost sm" disabled={!notYet.length} onClick={() => setSelected(new Set(notYet.map((d) => d.id)))}>Select not yet invited ({notYet.length})</button>
        <span className="small">{selected.size} selected</span>
      </div>
      <ul className="inv-list">
        {invitees.map((d) => (
          <li key={d.id}>
            <label className="inv-row">
              <input type="checkbox" checked={selected.has(d.id)} onChange={() => toggle(d.id)} />
              <span className="inv-who">
                <b>{d.name}</b>
                <span className="small">{[d.company, d.designation].filter(Boolean).join(' · ') || '—'}</span>
                <span className="inv-c">{d.phone || <i>No mobile number</i>}</span>
                <span className="inv-c">{d.email || <i>No email</i>}</span>
              </span>
              <span className="inv-st"><RegChip d={d} />{d.status === 'invited' && !d.invited_at && <span className="small"> not sent</span>}</span>
            </label>
            <span className="inv-acts">
              <button className="ghost sm" title="Copy registration link" onClick={async () => { try { await navigator.clipboard.writeText(registerLink(d)); toast('Link copied'); } catch { toast(registerLink(d)); } }}>Link</button>
              <button className="ghost sm" onClick={() => open(d)}>Edit</button>
              <button className="ghost sm inv-del" onClick={() => setDel(d)}>Delete</button>
            </span>
          </li>
        ))}
        {!invitees.length && <li className="small" style={{ padding: 12 }}>No invitees yet. Use + Add invitee, or paste a list below.</li>}
      </ul>
      <details className="card" style={{ margin: '12px 0' }}>
        <summary style={{ cursor: 'pointer', fontWeight: 700, minHeight: 32 }}>Add many at once</summary>
        <p className="small">One per line: Name, Company, Email, Phone.</p>
        <textarea value={rows} onChange={(e) => setRows(e.target.value)} placeholder="Ritu Sharma, Example Ltd, ritu@example.com, 9810000000" />
        <button style={{ marginTop: 8 }} onClick={addMany}>Add to list</button>
      </details>

      <Dialog open={!!edit} onClose={() => setEdit(null)} title={edit === 'new' ? 'Add invitee' : 'Edit invitee'}>
        <form onSubmit={(e) => { e.preventDefault(); save(); }}>
          <label className="f"><span>Name *</span><input required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
          <label className="f"><span>Email</span><input type="email" value={f.email} onChange={(e) => { setF({ ...f, email: e.target.value }); setErr(''); }} /></label>
          <label className="f"><span>Mobile</span><input inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></label>
          <label className="f"><span>Company</span><input value={f.company} onChange={(e) => setF({ ...f, company: e.target.value })} /></label>
          <label className="f"><span>Designation</span><input value={f.designation} onChange={(e) => setF({ ...f, designation: e.target.value })} /></label>
          {err && <div className="f-err">{err}</div>}
          <button type="submit" style={{ width: '100%' }}>{edit === 'new' ? 'Add invitee' : 'Save'}</button>
        </form>
      </Dialog>
      <Dialog open={!!del} onClose={() => setDel(null)} title="Delete invitee?">
        {del && <>
          <p>Delete <b>{del.name}</b> from {event.name}? This can&apos;t be undone.</p>
          {del.status !== 'invited' && <p className="f-err">{del.name} has already {del.status === 'pending' ? 'registered' : `been ${STATUS_LABEL[del.status].toLowerCase()}`}. Deleting removes their registration{del.status === 'approved' ? ' and their QR pass stops working' : ''}.</p>}
          <div className="row"><button className="warn" onClick={remove}>Delete</button><button className="ghost" onClick={() => setDel(null)}>Cancel</button></div>
        </>}
      </Dialog>
    </>
  );
}
