'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { supabaseBrowser } from '@/lib/supabase/client';
import type { Delegate, Desk, EventRow, PrintJob, Staff } from '@/lib/types';

interface Ctx {
  me: Staff | null;
  loading: boolean;
  online: boolean;
  events: EventRow[];
  event: EventRow | null;
  setEventId: (id: string) => void;
  delegates: Delegate[];
  desks: Desk[];
  jobs: PrintJob[];
  deskId: string | null;
  setDeskId: (id: string) => void;
  reload: () => Promise<void>;
  toast: (m: string) => void;
}
const DataCtx = createContext<Ctx | null>(null);
export const useData = () => {
  const c = useContext(DataCtx);
  if (!c) throw new Error('useData outside DataProvider');
  return c;
};

const ls = {
  get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
};

export function DataProvider({ children }: { children: React.ReactNode }) {
  const sb = supabaseBrowser();
  const [me, setMe] = useState<Staff | null>(null);
  const [loading, setLoading] = useState(true);
  const [online, setOnline] = useState(true);
  const [events, setEvents] = useState<EventRow[]>([]);
  const [eventId, setEventIdState] = useState<string | null>(null);
  const [delegates, setDelegates] = useState<Delegate[]>([]);
  const [desks, setDesks] = useState<Desk[]>([]);
  const [jobs, setJobs] = useState<PrintJob[]>([]);
  const [deskId, setDeskIdState] = useState<string | null>(null);
  const [msg, setMsg] = useState('');

  const toast = useCallback((m: string) => { setMsg(m); setTimeout(() => setMsg((x) => (x === m ? '' : x)), 3200); }, []);
  const setEventId = (id: string) => { ls.set('db-event', id); setEventIdState(id); };
  const setDeskId = (id: string) => { ls.set('db-desk', id); setDeskIdState(id); };

  // Who am I, and which events exist
  useEffect(() => {
    (async () => {
      const { data: { user } } = await sb.auth.getUser();
      if (user?.email) {
        const { data } = await sb.from('staff').select('*').eq('email', user.email.toLowerCase()).maybeSingle();
        setMe(data as Staff | null);
      }
      const { data: ev } = await sb.from('events').select('*').order('event_date', { ascending: false });
      const list = (ev || []) as EventRow[];
      setEvents(list);
      const saved = ls.get('db-event');
      setEventIdState(list.find((e) => e.id === saved)?.id || list[0]?.id || null);
      setDeskIdState(ls.get('db-desk'));
      setLoading(false);
    })();
  }, [sb]);

  const loadEventData = useCallback(async (id: string) => {
    const [d, k, j] = await Promise.all([
      sb.from('delegates').select('*').eq('event_id', id).order('name'),
      sb.from('desks').select('id,event_id,name,printer_kind,printer_name,printer_address,agent_seen_at,last_test_at').eq('event_id', id).order('created_at'),
      sb.from('print_jobs').select('*').eq('event_id', id).order('created_at', { ascending: false }).limit(50),
    ]);
    setDelegates((d.data || []) as Delegate[]);
    setDesks((k.data || []) as Desk[]);
    setJobs((j.data || []) as PrintJob[]);
  }, [sb]);

  const reload = useCallback(async () => {
    const { data: ev } = await sb.from('events').select('*').order('event_date', { ascending: false });
    setEvents((ev || []) as EventRow[]);
    if (eventId) await loadEventData(eventId);
  }, [sb, eventId, loadEventData]);

  // Live updates for the selected event
  useEffect(() => {
    if (!eventId) return;
    loadEventData(eventId);
    const upsert = <T extends { id: string }>(list: T[], row: T, del: boolean) =>
      del ? list.filter((x) => x.id !== row.id) : list.some((x) => x.id === row.id) ? list.map((x) => (x.id === row.id ? row : x)) : [row, ...list];
    const ch = sb
      .channel(`event-${eventId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'delegates', filter: `event_id=eq.${eventId}` }, (p) =>
        setDelegates((l) => upsert(l, (p.eventType === 'DELETE' ? p.old : p.new) as Delegate, p.eventType === 'DELETE')))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'desks', filter: `event_id=eq.${eventId}` }, (p) =>
        setDesks((l) => upsert(l, (p.eventType === 'DELETE' ? p.old : p.new) as Desk, p.eventType === 'DELETE')))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'print_jobs', filter: `event_id=eq.${eventId}` }, (p) =>
        setJobs((l) => upsert(l, (p.eventType === 'DELETE' ? p.old : p.new) as PrintJob, p.eventType === 'DELETE').slice(0, 50)))
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'events', filter: `id=eq.${eventId}` }, (p) =>
        setEvents((l) => l.map((e) => (e.id === (p.new as EventRow).id ? (p.new as EventRow) : e))))
      .subscribe((status) => {
        setOnline(status === 'SUBSCRIBED');
        if (status === 'SUBSCRIBED') loadEventData(eventId); // catch up after a reconnect
      });
    return () => { sb.removeChannel(ch); };
  }, [sb, eventId, loadEventData]);

  const event = useMemo(() => events.find((e) => e.id === eventId) || null, [events, eventId]);
  const validDesk = desks.find((d) => d.id === deskId)?.id || desks[0]?.id || null;

  return (
    <DataCtx.Provider value={{ me, loading, online, events, event, setEventId, delegates, desks, jobs, deskId: validDesk, setDeskId, reload, toast }}>
      {children}
      <div className={`toast ${msg ? 'on' : ''}`} role="status">{msg}</div>
    </DataCtx.Provider>
  );
}
