#!/usr/bin/env node
/**
 * Delegate Boarding print agent — runs on each check-in desk laptop.
 * Picks up badge jobs for its desk and sends them to the Zebra printer, then reports the result.
 * No dependencies: needs Node.js 18 or later.
 *
 *   APP_URL=https://checkin.teamcomputers.com DESK_KEY=xxxx PRINTER=192.168.1.50 node agent.mjs
 *
 * PRINTER is either
 *   - an IP address or host name → raw TCP on port 9100 (network Zebra), or
 *   - a printer queue name       → raw USB printing via the OS
 *     (macOS/Linux: `lp -o raw`; Windows: share the printer and use its share name, e.g. ZebraBadge).
 * Leave PRINTER empty to use the address saved for the desk in the app.
 */
import net from 'node:net';
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';

const cfgFile = path.join(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), 'config.json');
const cfg = fs.existsSync(cfgFile) ? JSON.parse(fs.readFileSync(cfgFile, 'utf8')) : {};
const APP_URL = (process.env.APP_URL || cfg.APP_URL || '').replace(/\/$/, '');
const DESK_KEY = process.env.DESK_KEY || cfg.DESK_KEY || '';
const PRINTER_OVERRIDE = process.env.PRINTER || cfg.PRINTER || '';
const POLL_MS = Number(process.env.POLL_MS || cfg.POLL_MS || 1000);

if (!APP_URL || !DESK_KEY) {
  console.error('Set APP_URL and DESK_KEY (environment or config.json next to agent.mjs).');
  process.exit(1);
}

const isHost = (s) => /^(\d{1,3}\.){3}\d{1,3}(:\d+)?$/.test(s) || /^[\w-]+(\.[\w-]+)+(:\d+)?$/.test(s);

function sendTcp(target, zpl) {
  const [host, port = '9100'] = target.split(':');
  return new Promise((resolve, reject) => {
    const sock = net.createConnection({ host, port: Number(port), timeout: 5000 }, () => sock.end(zpl, 'utf8'));
    sock.on('close', (hadErr) => (hadErr ? null : resolve()));
    sock.on('timeout', () => { sock.destroy(); reject(new Error(`Printer ${host} not responding`)); });
    sock.on('error', (e) => reject(new Error(`Printer ${host}: ${e.code || e.message}`)));
  });
}

function sendQueue(queue, zpl) {
  const file = path.join(os.tmpdir(), `badge-${Date.now()}.zpl`);
  fs.writeFileSync(file, zpl);
  const done = (resolve, reject) => (err, _o, stderr) => { fs.rmSync(file, { force: true }); err ? reject(new Error(stderr || err.message)) : resolve(); };
  return new Promise((resolve, reject) => {
    if (process.platform === 'win32') execFile('cmd', ['/c', 'copy', '/b', file, `\\\\localhost\\${queue}`], done(resolve, reject));
    else execFile('lp', ['-d', queue, '-o', 'raw', file], done(resolve, reject));
  });
}

async function call(method, body) {
  const res = await fetch(`${APP_URL}/api/print-agent`, {
    method, headers: { 'x-desk-key': DESK_KEY, 'content-type': 'application/json' }, body: body && JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

let announced = false;
async function loop() {
  try {
    const { desk, jobs } = await call('GET');
    if (!announced) { console.log(`Connected as "${desk.name}". Printer: ${PRINTER_OVERRIDE || desk.printer_address || '(not set)'}`); announced = true; }
    for (const j of jobs) {
      const target = PRINTER_OVERRIDE || desk.printer_address;
      try {
        if (!target) throw new Error('No printer address set for this desk');
        await (isHost(target) ? sendTcp(target, j.zpl) : sendQueue(target, j.zpl));
        await call('POST', { id: j.id, ok: true });
        console.log(new Date().toLocaleTimeString(), 'printed', j.kind, '—', j.name);
      } catch (e) {
        await call('POST', { id: j.id, ok: false, error: e.message }).catch(() => {});
        console.error(new Date().toLocaleTimeString(), 'FAILED', j.name, '—', e.message);
      }
    }
  } catch (e) {
    console.error(new Date().toLocaleTimeString(), 'Cannot reach the app:', e.message);
    await new Promise((r) => setTimeout(r, 4000));
  }
  setTimeout(loop, POLL_MS);
}
loop();
