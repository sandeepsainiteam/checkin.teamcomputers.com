'use client';
import { useState } from 'react';
import { useData } from '@/components/Data';
import { Badge, JobChip } from '@/components/ui';
import { supabaseBrowser } from '@/lib/supabase/client';
import { dayClock } from '@/lib/format';
import type { Desk } from '@/lib/types';

const KINDS = [
  { v: 'zebra', l: 'Zebra label printer (via print agent)' },
  { v: 'browser', l: 'This browser prints (laptop with silent kiosk printing)' },
  { v: 'none', l: 'No printer' },
];

function DeskCard({ d }: { d: Desk }) {
  const { event, jobs, toast, deskId, setDeskId } = useData();
  const [x, setX] = useState(d);
  const [key, setKey] = useState('');
  const sb = supabaseBrowser();
  const agentOnline = d.agent_seen_at && Date.now() - new Date(d.agent_seen_at).getTime() < 30000;
  const lastTest = jobs.find((j) => j.desk_id === d.id && j.kind === 'test');
  const save = async () => {
    const { error } = await sb.from('desks').update({ name: x.name, printer_kind: x.printer_kind, printer_name: x.printer_name, printer_address: x.printer_address }).eq('id', d.id);
    toast(error ? error.message : 'Printer saved');
  };
  const test = async () => {
    await save();
    setDeskId(d.id);
    const { error } = await sb.from('print_jobs').insert({ event_id: event!.id, desk_id: d.id, kind: 'test', name: 'Test Print', company: 'Team Computers' });
    toast(error ? error.message : 'Test label sent');
  };
  return (
    <div className="card" style={{ marginBottom: 12 }}>
      <label className="f"><span>Printer label</span><input value={x.name} onChange={(e) => setX({ ...x, name: e.target.value })} /></label>
      <label className="f"><span>Printing</span>
        <select value={x.printer_kind} onChange={(e) => setX({ ...x, printer_kind: e.target.value as Desk['printer_kind'] })}>{KINDS.map((k) => <option key={k.v} value={k.v}>{k.l}</option>)}</select>
      </label>
      {x.printer_kind === 'zebra' && <>
        <label className="f"><span>Printer name</span><input value={x.printer_name} placeholder="Zebra ZD421d" onChange={(e) => setX({ ...x, printer_name: e.target.value })} /></label>
        <label className="f"><span>Printer address</span><input value={x.printer_address} placeholder="192.168.1.50 (network) or USB queue name" onChange={(e) => setX({ ...x, printer_address: e.target.value })} /></label>
        <p className="small"><span className={`dot ${agentOnline ? '' : 'off'}`} />Print agent {agentOnline ? 'online' : d.agent_seen_at ? `last seen ${dayClock(d.agent_seen_at, event!.tz)}` : 'not connected yet'}</p>
        <div className="row" style={{ marginBottom: 8 }}>
          <button className="ghost sm" onClick={async () => { const r = await fetch(`/api/desks/${d.id}/key`); const j = await r.json(); setKey(j.key || j.error); }}>Show agent key</button>
          {key && <code style={{ fontSize: 13 }}>{key}</code>}
        </div>
      </>}
      {x.printer_kind === 'browser' && <p className="small">Open the Scan screen or the kiosk on the laptop connected to this printer, and tap Print badges here. Start Chrome with <code>--kiosk-printing</code> and make the label printer the default so badges print without a dialog.</p>}
      <div className="row">
        <button className="ghost" onClick={save}>Save</button>
        <button onClick={test} disabled={x.printer_kind === 'none'}>Test print</button>
        {deskId === d.id ? <span className="chip c-in">Badges print here</span> : <button className="ghost sm" onClick={() => { setDeskId(d.id); toast(`Badges from this device now print on ${d.name}`); }}>Print badges here</button>}
        <span className="small">{d.last_test_at ? `Last successful test ${dayClock(d.last_test_at, event!.tz)}` : 'No test print yet'}</span>
        {lastTest && <JobChip j={lastTest} />}
      </div>
    </div>
  );
}

export default function Desks() {
  const { event, desks, toast } = useData();
  const [n, setN] = useState('Siddharth Rajagopalan-Venkataraman');
  const [c, setC] = useState('Himalaya Precision Engineering & Manufacturing');
  if (!event) return null;
  return (
    <section className="band">
      <h1>Badges & printers</h1>
      <p className="sub">2 × 1.5 inch label. Name on top in larger bold, company below in smaller bold, centred and shrunk to fit.</p>
      <div className="grid2">
        <div>
          <h2>Printers</h2>
          {desks.map((d) => <DeskCard key={d.id} d={d} />)}
          <button className="ghost" onClick={async () => {
            const { error } = await supabaseBrowser().from('desks').insert({ event_id: event.id, name: `Printer ${desks.length + 1}` });
            toast(error ? error.message : 'Printer added');
          }}>+ Add printer</button>
        </div>
        <div>
          <h2>Label preview at true size</h2>
          <label className="f"><span>Name</span><input value={n} onChange={(e) => setN(e.target.value)} /></label>
          <label className="f"><span>Company</span><input value={c} onChange={(e) => setC(e.target.value)} /></label>
          <div className="card" style={{ display: 'grid', placeItems: 'center', padding: 28 }}><Badge name={n} company={c} /></div>
          <p className="small" style={{ marginTop: 8 }}>Zebra printers use the same layout rules in ZPL, so the printed label matches this preview.</p>
        </div>
      </div>
    </section>
  );
}
