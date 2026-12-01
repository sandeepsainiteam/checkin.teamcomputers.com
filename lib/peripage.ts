/**
 * Direct printing to a PeriPage thermal printer from a laptop, using Chrome's Web Serial API over the
 * printer's Bluetooth serial port (SPP/RFCOMM), or the "Standard Serial over Bluetooth link" COM port Windows creates.
 *
 * PeriPage publishes no protocol. Commands follow the community reverse engineering in
 * github.com/bitrate16/peripage-python (A6 / A6+): reset, concentration, raster rows in chunks of ≤255, feed.
 * Rows are 1 bit per dot, most significant bit first, 1 = black.
 */
import { badgeCanvas } from './badgeImage';

export type PeriModel = 'A6p' | 'A6';
export const MODELS: Record<PeriModel, { label: string; width: number }> = {
  A6p: { label: 'PeriPage A6+ (most "PeriPage+" printers)', width: 576 },
  A6: { label: 'PeriPage A6', width: 384 },
};
const SPP = '00001101-0000-1000-8000-00805f9b34fb';
const hex = (h: string) => Uint8Array.from(h.match(/../g)!.map((b) => parseInt(b, 16)));
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Minimal Web Serial typings (not in TypeScript's DOM lib yet).
interface SPort { open(o: { baudRate: number }): Promise<void>; close(): Promise<void>; readonly writable: WritableStream<Uint8Array> | null; getInfo(): { bluetoothServiceClassId?: string } }
interface SSerial { requestPort(o?: { filters?: unknown[]; allowedBluetoothServiceClassIds?: string[] }): Promise<SPort>; getPorts(): Promise<SPort[]> }
const serial = (): SSerial | undefined => (typeof navigator !== 'undefined' ? (navigator as unknown as { serial?: SSerial }).serial : undefined);

/** True on desktop Chrome / Edge. Phones keep using the PeriPage app through the share sheet. */
export const laptopPrintSupported = () => !!serial() && !/Android|iPhone|iPad/i.test(navigator.userAgent);

export const getModel = (): PeriModel => ((typeof localStorage !== 'undefined' && localStorage.getItem('pp-model')) as PeriModel) || 'A6p';
export const setModel = (m: PeriModel) => localStorage.setItem('pp-model', m);

let port: SPort | null = null;
let busy: Promise<void> = Promise.resolve();
const listeners = new Set<(s: string) => void>();
let status: 'none' | 'ready' | 'printing' = 'none';
const emit = (s: typeof status) => { status = s; listeners.forEach((f) => f(s)); };
export const onStatus = (f: (s: string) => void) => { listeners.add(f); f(status); return () => { listeners.delete(f); }; };

async function openPort(p: SPort) {
  if (!p.writable) await p.open({ baudRate: 115200 });
  port = p; emit('ready');
}

/** Re-opens a printer the user already chose on this computer (no prompt). */
export async function reconnect(): Promise<boolean> {
  const s = serial(); if (!s) return false;
  const ports = await s.getPorts().catch(() => []);
  const p = ports.find((x) => x.getInfo().bluetoothServiceClassId) || ports[0];
  if (!p) return false;
  try { await openPort(p); return true; } catch { return false; }
}

/** Asks Chrome to show its device picker; the user picks "PeriPage+…" (or its COM port). Must run from a click. */
export async function connect(): Promise<void> {
  const s = serial(); if (!s) throw new Error('Use Chrome or Edge on a laptop to print directly');
  const p = await s.requestPort({ allowedBluetoothServiceClassIds: [SPP] });
  try { await openPort(p); }
  catch (e) { throw new Error(`Couldn't open the printer. Turn it on, keep it near the laptop and try again (${(e as Error).message})`); }
}

export async function disconnect() { try { await port?.close(); } catch { /* already closed */ } port = null; emit('none'); }
export const isConnected = () => !!port?.writable;

function rasterRows(name: string, company: string, width: number): Uint8Array[] {
  const c = badgeCanvas(name, company, width);
  const { data } = c.getContext('2d')!.getImageData(0, 0, c.width, c.height);
  const rowBytes = width / 8, rows: Uint8Array[] = [];
  for (let y = 0; y < c.height; y++) {
    const r = new Uint8Array(rowBytes);
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4, lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      if (lum < 128) r[x >> 3] |= 0x80 >> (x & 7);
    }
    rows.push(r);
  }
  return rows;
}

/** Prints one badge. Calls are queued so two quick clicks never interleave on the printer. */
export function printBadge(name: string, company: string): Promise<void> {
  const job = busy.then(async () => {
    if (!isConnected()) throw new Error('PeriPage is not connected');
    const width = MODELS[getModel()].width, rowBytes = width / 8;
    const rows = rasterRows(name, company, width);
    const w = port!.writable!.getWriter();
    emit('printing');
    try {
      await w.write(hex('10ff100002')); // darkest concentration
      await sleep(50);
      for (let i = 0; i < rows.length; i += 255) {
        const chunk = rows.slice(i, i + 255);
        await w.write(hex('10fffe01000000000000000000000000')); // reset
        await w.write(Uint8Array.from([0x1d, 0x76, 0x30, 0x00, rowBytes, 0x00, chunk.length, 0x00]));
        for (const r of chunk) { await w.write(r); await sleep(10); }
      }
      await w.write(Uint8Array.from([0x1b, 0x4a, 0x60])); // feed past the tear bar
    } finally {
      w.releaseLock(); emit(isConnected() ? 'ready' : 'none');
    }
  });
  busy = job.catch(() => undefined);
  return job;
}
