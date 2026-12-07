'use client';
import { useEffect, useState } from 'react';
import { shareBadge } from '@/lib/badgeImage';
import * as pp from '@/lib/peripage';

/** Laptop: connect a PeriPage once (Chrome's Bluetooth picker), then print badges straight to it. */
export function PeriPageCard() {
  const [msg, toast] = useState('');
  const [ok, setOk] = useState(false);
  const [status, setStatus] = useState('none');
  const [model, setModelState] = useState<pp.PeriModel>('A6p');
  useEffect(() => {
    setOk(pp.laptopPrintSupported()); setModelState(pp.getModel());
    const off = pp.onStatus(setStatus);
    pp.reconnect();
    return off;
  }, []);
  if (!ok) return null;
  return (
    <div className="card" style={{ padding: 14, marginBottom: 12 }}>
      <div className="row between" style={{ alignItems: 'center', gap: 8 }}>
        <div><b>PeriPage printer</b>
          <div className="small">{status === 'printing' ? 'Printing…' : status === 'ready' ? 'Connected. Badges print when you click Print badge.' : 'Not connected'}</div></div>
        {status === 'none'
          ? <button className="sm" onClick={async () => { try { await pp.connect(); toast('PeriPage connected'); } catch (e) { if ((e as Error).name !== 'NotFoundError') toast((e as Error).message); } }}>Connect PeriPage</button>
          : <button className="ghost sm" onClick={() => pp.disconnect()}>Disconnect</button>}
      </div>
      <label className="small" style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 8 }}>Model
        <select value={model} style={{ width: 'auto', minHeight: 32, padding: '2px 8px' }} onChange={(e) => { const m = e.target.value as pp.PeriModel; pp.setModel(m); setModelState(m); }}>
          {Object.entries(pp.MODELS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </select>
      </label>
      {status !== 'none' && <button className="ghost sm" style={{ marginTop: 8 }} onClick={async () => { try { await pp.printBadge('Test Badge', 'Team Computers'); toast(''); } catch (e) { toast((e as Error).message); } }}>Print a test badge</button>}
      {msg && <div className="small" role="status" style={{ marginTop: 6 }}>{msg}</div>}
    </div>
  );
}

/** One button for every device: prints straight to a connected PeriPage on a laptop, otherwise hands the picture to the phone's PeriPage app. */
export function PeriPagePrintButton({ name, company, className = 'sm', label = 'Print badge (PeriPage)' }: { name: string; company: string; className?: string; label?: string }) {
  const [msg, toast] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <span style={{ display: 'inline-flex', flexDirection: 'column', gap: 4 }}>
    <button className={className} disabled={busy} onClick={async () => {
      if (pp.laptopPrintSupported()) {
        setBusy(true); toast('');
        try {
          if (!pp.isConnected() && !(await pp.reconnect())) await pp.connect();
          await pp.printBadge(name, company);
          toast(`Badge printed for ${name}`);
        } catch (e) {
          if ((e as Error).name !== 'NotFoundError') toast(`Not printed: ${(e as Error).message}`);
        } finally { setBusy(false); }
        return;
      }
      const r = await shareBadge(name, company, pp.MODELS[pp.getModel()].width);
      if (r === 'saved') toast('Badge saved as a picture. Open the PeriPage app → Picture, choose it and print.');
    }}>{busy ? 'Printing…' : label}</button>
    {msg && <span className="small" role="status">{msg}</span>}
    </span>
  );
}
