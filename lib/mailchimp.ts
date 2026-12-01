import 'server-only';
import crypto from 'node:crypto';
import { APP_URL, eventWhen, icsLink, longDate, passLink, registerLink } from './format';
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
  { tag: 'PASSURL', name: 'QR pass link' }, { tag: 'QRIMG', name: 'QR image link' }, { tag: 'QRCODE', name: 'QR code text' },
  { tag: 'CALLINK', name: 'Add to calendar link' },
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

/**
 * Approval confirmations through a Mailchimp Customer Journey (sent from the audience's verified sender,
 * e.g. events@teamcomputers.com). On approval the delegate is added/updated with their pass details and the
 * CONFIRM tag is re-applied; a one-step journey "Tag added: Confirmed → Send email" does the sending.
 * Turn on with CONFIRM_VIA_MAILCHIMP=1 once that journey is live, so nobody gets two confirmations.
 */
export const confirmViaMailchimp = () => mailchimpConfigured() && /^(1|true|on|yes)$/i.test(process.env.CONFIRM_VIA_MAILCHIMP || '');
export const confirmTag = () => (process.env.MAILCHIMP_CONFIRM_TAG || 'Confirmed').slice(0, 90);

export async function queueConfirmation(e: EventRow, d: Delegate) {
  if (!d.email || !d.qr) throw new Error('Mailchimp: delegate has no email or QR code');
  const audience = process.env.MAILCHIMP_AUDIENCE_ID!;
  await ensureMergeFields(audience);
  const hash = crypto.createHash('md5').update(d.email.toLowerCase()).digest('hex');
  const [first, ...rest] = d.name.trim().split(/\s+/);
  const member = await mc(`lists/${audience}/members/${hash}`, {
    method: 'PUT',
    body: JSON.stringify({
      email_address: d.email, status_if_new: 'subscribed',
      merge_fields: {
        FNAME: first || '', LNAME: rest.join(' '), COMPANY: d.company || '',
        EVENT: e.name, EVDATE: `${longDate(e.event_date)}, ${eventWhen(e)}`, EVCITY: e.venue || '',
        PASSURL: passLink(d), QRIMG: `${APP_URL}/api/qr/${d.token}`, QRCODE: d.qr, CALLINK: icsLink(d),
      },
    }),
  });
  if (member?.status && member.status !== 'subscribed') {
    throw new Error(`Mailchimp: ${d.email} is "${member.status}" in the audience, so the journey can't email them`);
  }
  const tag = confirmTag();
  const tagsPath = `lists/${audience}/members/${hash}/tags`;
  // Remove then re-add, so a delegate confirmed for an earlier event enters the journey again.
  await mc(tagsPath, { method: 'POST', body: JSON.stringify({ tags: [{ name: tag, status: 'inactive' }] }) });
  await mc(tagsPath, { method: 'POST', body: JSON.stringify({ tags: [{ name: tag, status: 'active' }, { name: eventTag(e), status: 'active' }] }) });
  return { tag };
}
