'use client';
import { useEffect, useMemo, useState } from 'react';
import { useData } from '@/components/Data';
import { api, RegChip } from '@/components/ui';
import { WaQueue } from '@/components/WaQueue';
import { MailchimpCard } from '@/components/MailchimpCard';
import { EventTabs } from '@/components/EventTabs';
import { InviteList } from '@/components/InviteList';
import { longDate } from '@/lib/format';
import { supabaseBrowser } from '@/lib/supabase/client';
import { fill, registerLink, tplOf } from '@/lib/format';
import type { Templates } from '@/lib/types';

export default function Invite() {
  const { event, delegates, toast, reload } = useData();
  const [t, setT] = useState<Templates | null>(null);
  const [who, setWho] = useState('');
  const [rows, setRows] = useState('');
  const [busy, setBusy] = useState(false);
  const [sel, setSel] = useState<Set<string>>(new Set());
  useEffect(() => { setSel(new Set()); }, [event?.id]);
  useEffect(() => { if (event) setT(tplOf(event)); }, [event?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const invitees = useMemo(() => delegates.filter((d) => d.source !== 'walkin'), [delegates]);
  if (!event || !t) return null;
  const notSent = invitees.filter((d) => d.status === 'invited' && !d.invited_at).length;
  const sample = invitees.find((d) => d.id === who) || invitees.find((d) => sel.has(d.id)) || invitees[0] || { name: 'Ritu Sharma', company: 'Example Ltd', token: '' };
  const set = (p: Partial<Templates>) => setT({ ...t, ...p });
  const save = async () => { const { error } = await supabaseBrowser().from('events').update({ tpl: t }).eq('id', event.id); if (error) throw error; };

  const upload = async (f: File) => {
    const path = `${event.id}/${Date.now()}-${f.name.replace(/[^\w.-]/g, '_')}`;
    const sb = supabaseBrowser();
    const { error } = await sb.storage.from('invites').upload(path, f, { contentType: f.type, upsert: false });
    if (error) return toast(error.message);
    set({ image: sb.storage.from('invites').getPublicUrl(path).data.publicUrl });
    toast('Image added — save copy to keep it');
  };

  const importRows = async () => {
    const list = rows.split('\n').map((l) => l.split(',').map((s) => s.trim())).filter((p) => p[0]).map(([name, email = '', phone = '', company = '', designation = '']) =>
      ({ event_id: event.id, name, email: email.toLowerCase(), phone, company, designation, status: 'invited', source: 'invite' }));
    if (!list.length) return toast('Paste at least one line');
    const { error } = await supabaseBrowser().from('delegates').insert(list);
    if (error) return toast(error.message);
    setRows(''); toast(`${list.length} invitee(s) added`); reload();
  };

  const send = async (mode: 'new' | 'all' | 'ids') => {
    setBusy(true);
    try {
      await save();
      const r = await api<{ delegates: number; sent: number; failed: number; logged: number }>('/api/invite', { eventId: event.id, mode, ids: [...sel] });
      toast(`${r.delegates} delegate(s): ${r.sent} sent${r.failed ? `, ${r.failed} failed` : ''}${r.logged ? `, ${r.logged} waiting (WhatsApp: tap Send below)` : ''}`);
    } catch (e) { toast((e as Error).message); } finally { setBusy(false); }
  };

  const img = t.image ? <img alt="" src={t.image} /> : null;
  return (
    <section className="band">
      <h1>Invitations</h1>
      <EventTabs kind="invited" />
      <div className="inv-for">Inviting people to <b>{event.name}</b><span>{longDate(event.event_date)}{event.venue ? ` · ${event.venue}` : ''}</span></div>
      <p className="sub">Write once, preview per channel, send personal registration links. Placeholders: {'{{name}} {{company}} {{event}} {{date}} {{time}} {{venue}} {{link}}'}</p>
      <WaQueue />
      <MailchimpCard waiting={invitees.filter((d) => d.status === 'invited' && d.email).length} />
      <div className="grid2">
        <div>
          <div className="row" style={{ marginBottom: 8 }}>
            <label className="chk"><input type="checkbox" checked={t.channels.email} onChange={(e) => set({ channels: { ...t.channels, email: e.target.checked } })} /> Email</label>
            <label className="chk"><input type="checkbox" checked={t.channels.wa} onChange={(e) => set({ channels: { ...t.channels, wa: e.target.checked } })} /> WhatsApp</label>
          </div>
          <label className="f"><span>Email subject</span><input value={t.subject} onChange={(e) => set({ subject: e.target.value })} /></label>
          <label className="f"><span>Email body</span><textarea rows={8} value={t.email} onChange={(e) => set({ email: e.target.value })} /></label>
          <label className="f"><span>WhatsApp message (preview of your approved template)</span><textarea rows={4} value={t.wa} onChange={(e) => set({ wa: e.target.value })} />
            <span className="small" style={{ fontWeight: 400 }}>WhatsApp sends the Meta-approved template; this text is for preview. The image is sent as the template header.</span></label>
          <div className="row" style={{ marginBottom: 18 }}>
            <label className="btn ghost">Upload image<input type="file" accept="image/*" hidden onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} /></label>
            {t.image && <button className="ghost" onClick={() => set({ image: '' })}>Remove image</button>}
            <button className="ghost" onClick={() => save().then(() => toast('Copy saved'), (e) => toast(e.message))}>Save copy</button>
          </div>

          <InviteList invitees={invitees} selected={sel} setSelected={setSel} />
        </div>

        <div>
          <h2>Preview</h2>
          <label className="f"><span>Preview as</span>
            <select value={who} onChange={(e) => setWho(e.target.value)}>{invitees.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
          </label>
          {t.channels.email && <div className="msg"><div className="hd">Email · To: {(sample as { email?: string }).email || 'delegate@example.com'}<br /><b style={{ color: 'var(--ink)' }}>{fill(t.subject, event, sample)}</b></div>{img}<div className="bd">{fill(t.email, event, sample)}</div></div>}
          {t.channels.wa && <div className="wa"><div className="small" style={{ marginBottom: 6 }}>WhatsApp</div><div className="bub">{img}{fill(t.wa, event, sample)}</div></div>}
          <div className="row" style={{ marginTop: 16 }}>
            <button disabled={busy || !sel.size} onClick={() => send('ids')}>{busy ? 'Sending…' : `Send invite to ${sel.size} selected`}</button>
          </div>
          {(() => { const noEmail = invitees.filter((d) => sel.has(d.id) && !d.email).length; return t.channels.email && noEmail ? <p className="warn-line">{noEmail} selected {noEmail === 1 ? 'person has' : 'people have'} no email, so they won&apos;t get the invitation email.</p> : null; })()}
          {sel.size > 0 && [...sel].some((id) => invitees.find((d) => d.id === id)?.status !== 'invited') && <p className="small">Only people still marked Invited are sent the invitation; registered people are skipped.</p>}
        </div>
      </div>
    </section>
  );
}
