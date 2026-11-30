import 'server-only';
import crypto from 'node:crypto';
import { eventWhen, longDate, registerLink } from './format';
import type { Delegate, EventRow } from './types';

/**
 * Mailchimp Marketing: puts invitees into your audience with their personal registration link,
 * tagged with the event name. You then send one campaign to that tag using *|FNAME|* and *|REGLINK|*.
 * Needs MAILCHIMP_API_KEY (ends in -usNN) and MAILCHIMP_AUDIENCE_ID.
 */
export const mailchimpConfigured = () => !!(process.env.MAILCHIMP_API_KEY && process.env.MAILCHIMP_AUDIENCE_ID);

const MERGE_FIELDS: { tag: string; name: string }[] = [
  { tag: 'REGLINK', name: 'Registration link' }, { tag: 'COMPANY', name: 'Company' }, { tag: 'EVENT', name: 'Event' },
  { tag: 'EVDATE', name: 'Event date' }, { tag: 'EVCITY', name: 'Event city' },
];

async function mc(path: string, init: RequestInit = {}) {
  const key = process.env.MAILCHIMP_API_KEY!;
  const dc = key.split('-').pop();
  const res = await fetch(`https://${dc}.api.mailchimp.com/3.0/${path}`, {
    ...init,
    headers: { Authorization: `Basic ${Buffer.from(`any:${key}`).toString('base64')}`, 'Content-Type': 'application/json', ...(init.headers || {}) },
  });
  const body = res.status === 204 ? {} : await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Mailchimp: ${body?.detail || body?.title || `HTTP ${res.status}`}`);
  return body;
}

export const eventTag = (e: EventRow) => e.name.slice(0, 90);

/** Creates the merge fields the campaign needs, once per audience. */
async function ensureMergeFields(list: string) {
  const have = await mc(`lists/${list}/merge-fields?count=100&fields=merge_fields.tag`);
  const tags = new Set((have.merge_fields || []).map((f: { tag: string }) => f.tag));
  for (const f of MERGE_FIELDS) {
    if (!tags.has(f.tag)) await mc(`lists/${list}/merge-fields`, { method: 'POST', body: JSON.stringify({ tag: f.tag, name: f.name, type: 'text', required: false }) });
  }
}

/** Adds or updates each invitee and tags them with the event. Returns per-delegate results. */
export async function syncInvitees(e: EventRow, list: Delegate[]) {
  const audience = process.env.MAILCHIMP_AUDIENCE_ID!;
  await ensureMergeFields(audience);
  const tag = eventTag(e);
  const out: { id: string; ok: boolean; error?: string }[] = [];
  for (const d of list) {
    if (!d.email) { out.push({ id: d.id, ok: false, error: 'No email' }); continue; }
    const hash = crypto.createHash('md5').update(d.email.toLowerCase()).digest('hex');
    const [first, ...rest] = d.name.trim().split(/\s+/);
    try {
      await mc(`lists/${audience}/members/${hash}`, {
        method: 'PUT',
        body: JSON.stringify({
          email_address: d.email, status_if_new: 'subscribed',
          merge_fields: {
            FNAME: first || '', LNAME: rest.join(' '), COMPANY: d.company || '', REGLINK: registerLink(d),
            EVENT: e.name, EVDATE: `${longDate(e.event_date)}, ${eventWhen(e)}`, EVCITY: e.venue || '',
          },
        }),
      });
      await mc(`lists/${audience}/members/${hash}/tags`, { method: 'POST', body: JSON.stringify({ tags: [{ name: tag, status: 'active' }] }) });
      out.push({ id: d.id, ok: true });
    } catch (err) {
      out.push({ id: d.id, ok: false, error: (err as Error).message });
    }
  }
  return { tag, results: out };
}
