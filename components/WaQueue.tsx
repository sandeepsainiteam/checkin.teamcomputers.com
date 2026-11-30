'use client';
import { useCallback, useEffect, useState } from 'react';
import { supabaseBrowser } from '@/lib/supabase/client';
import { waLink } from '@/lib/format';
import type { MessageRow } from '@/lib/types';
import { useData } from './Data';
import { api } from './ui';

const KIND: Record<string, string> = {
  invitation: 'Invitation', confirmation: 'QR pass', reminder_t2: 'Reminder (2 days)', reminder_day: 'Reminder (today)',
};

/** Opens the message in WhatsApp and marks it sent. Used when the WhatsApp Business API isn't connected. */
export function WaSendButton({ m, onSent }: { m: MessageRow; onSent?: () => void }) {
  const { toast } = useData();
  return (
    <a className="btn sm wa-btn" href={waLink(m.recipient, m.body)} target="_blank" rel="noopener"
      onClick={() => { api('/api/messages/tapped', { id: m.id }).then(() => onSent?.()).catch((e) => toast((e as Error).message)); }}>
      Send on WhatsApp
    </a>
  );
}

/** List of WhatsApp messages waiting to be sent from an organizer's own WhatsApp. Hidden when there are none. */
export function WaQueue({ kinds }: { kinds?: string[] }) {
  const { event, delegates } = useData();
  const [list, setList] = useState<MessageRow[]>([]);
  const load = useCallback(async () => {
    if (!event) return;
    let q = supabaseBrowser().from('messages').select('*').eq('event_id', event.id).eq('channel', 'whatsapp').eq('status', 'logged').order('created_at');
    if (kinds) q = q.in('kind', kinds);
    const { data } = await q;
    setList((data || []) as MessageRow[]);
  }, [event?.id, kinds?.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [load, delegates]);
  if (!list.length) return null;
  const nameOf = (id: string | null) => delegates.find((d) => d.id === id);
  return (
    <div className="card wa-queue">
      <h2 style={{ marginTop: 0 }}>WhatsApp to send ({list.length})</h2>
      <p className="small">Tap <b>Send on WhatsApp</b>: WhatsApp opens with the message ready, then press send. Each one is ticked off here.</p>
      <ul className="wa-list">
        {list.map((m) => {
          const d = nameOf(m.delegate_id);
          return (
            <li key={m.id}>
              <div><div className="dl-co">{d?.company}</div><b>{d?.name || m.recipient}</b>
                <div className="small">{KIND[m.kind] || m.kind} · {m.recipient}</div></div>
              <WaSendButton m={m} onSent={() => setList((l) => l.filter((x) => x.id !== m.id))} />
            </li>
          );
        })}
      </ul>
    </div>
  );
}
