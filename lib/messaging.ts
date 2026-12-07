import 'server-only';
import QRCode from 'qrcode';
import nodemailer from 'nodemailer';
import { supabaseAdmin } from './supabase/server';
import { confirmTag, confirmViaMailchimp, queueConfirmation } from './mailchimp';
import type { Delegate, EventRow, Reminder } from './types';
import {
  APP_URL, eventWhen, fill, googleCalendar, icsFile, icsLink, longDate, outlookCalendar, passLink, registerLink, tplOf,
  placeOf,
} from './format';

type Channel = 'email' | 'whatsapp';
interface SendResult { status: 'sent' | 'failed' | 'logged'; error?: string; providerId?: string }

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const textToHtml = (t: string) => esc(t).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1">$1</a>').replace(/\n/g, '<br>');

/* ---------------- Providers ---------------- */

async function sendEmail(o: {
  to: string; subject: string; text: string; html: string;
  images?: { name: string; type: string; content: string }[];
  attachments?: { name: string; type: string; content: string }[];
}): Promise<SendResult> {
  if (process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD) return sendGmail(o);
  const key = process.env.MANDRILL_API_KEY;
  if (!key) return { status: 'logged', error: 'Email not configured (GMAIL_USER / GMAIL_APP_PASSWORD) — message logged, not sent' };
  try {
    const res = await fetch('https://mandrillapp.com/api/1.0/messages/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        key,
        message: {
          from_email: process.env.MAIL_FROM, from_name: process.env.MAIL_FROM_NAME || 'Team Computers Events',
          to: [{ email: o.to, type: 'to' }], subject: o.subject, text: o.text, html: o.html,
          images: o.images, attachments: o.attachments, track_opens: true, track_clicks: false,
        },
      }),
    });
    const body = await res.json();
    const r = Array.isArray(body) ? body[0] : body;
    if (!res.ok || ['rejected', 'invalid'].includes(r?.status)) return { status: 'failed', error: r?.reject_reason || r?.message || `HTTP ${res.status}` };
    return { status: 'sent', providerId: r?._id };
  } catch (e) {
    return { status: 'failed', error: String(e) };
  }
}

/** Gmail / Google Workspace over SMTP with an app password. Workspace allows ~2,000 messages a day per mailbox. */
let gmail: nodemailer.Transporter | null = null;
async function sendGmail(o: Parameters<typeof sendEmail>[0]): Promise<SendResult> {
  gmail ??= nodemailer.createTransport({
    host: 'smtp.gmail.com', port: 465, secure: true,
    auth: { user: process.env.GMAIL_USER, pass: process.env.GMAIL_APP_PASSWORD!.replace(/\s/g, '') },
  });
  try {
    const info = await gmail.sendMail({
      from: { name: process.env.MAIL_FROM_NAME || 'Team Computers Events', address: process.env.MAIL_FROM || process.env.GMAIL_USER! },
      to: o.to, subject: o.subject, text: o.text, html: o.html,
      attachments: [
        ...(o.images || []).map((i) => ({ filename: `${i.name}.png`, content: i.content, encoding: 'base64', contentType: i.type, cid: i.name })),
        ...(o.attachments || []).map((a) => ({ filename: a.name, content: a.content, encoding: 'base64', contentType: a.type })),
      ],
    });
    return { status: 'sent', providerId: info.messageId };
  } catch (e) {
    return { status: 'failed', error: e instanceof Error ? e.message : String(e) };
  }
}

/** WhatsApp Cloud API: business-initiated messages must use a Meta-approved template. */
async function sendWhatsApp(o: { to: string; template: string; params: string[]; headerImage?: string }): Promise<SendResult> {
  const token = process.env.WHATSAPP_TOKEN, phoneId = process.env.WHATSAPP_PHONE_ID;
  if (!token || !phoneId) return { status: 'logged', error: 'Ready to send from your WhatsApp (tap Send on WhatsApp)' };
  const to = o.to.replace(/[^\d]/g, '').replace(/^0+/, '');
  const components: unknown[] = [];
  if (o.headerImage) components.push({ type: 'header', parameters: [{ type: 'image', image: { link: o.headerImage } }] });
  components.push({ type: 'body', parameters: o.params.map((text) => ({ type: 'text', text: text.slice(0, 900) })) });
  try {
    const res = await fetch(`https://graph.facebook.com/v21.0/${phoneId}/messages`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messaging_product: 'whatsapp', to: to.length === 10 ? `91${to}` : to, type: 'template',
        template: { name: o.template, language: { code: process.env.WA_TPL_LANG || 'en' }, components },
      }),
    });
    const body = await res.json();
    if (!res.ok) return { status: 'failed', error: body?.error?.message || `HTTP ${res.status}` };
    return { status: 'sent', providerId: body?.messages?.[0]?.id };
  } catch (e) {
    return { status: 'failed', error: String(e) };
  }
}

async function log(e: EventRow, d: Delegate | null, kind: string, channel: Channel, recipient: string, body: string, r: SendResult) {
  await supabaseAdmin().from('messages').insert({
    event_id: e.id, delegate_id: d?.id ?? null, kind, channel, recipient, body: body.slice(0, 4000),
    status: r.status, error: r.error ?? null, provider_id: r.providerId ?? null,
  });
  return r;
}

const qrPng = (code: string) => QRCode.toDataURL(code, { margin: 2, width: 480, errorCorrectionLevel: 'M' }).then((u) => u.split(',')[1]);

/* ---------------- Messages ---------------- */

export async function sendInvitation(e: EventRow, d: Delegate) {
  const t = tplOf(e), out: SendResult[] = [];
  if (t.channels.email && d.email) {
    const text = fill(t.email, e, d);
    const img = t.image ? `<p><img src="${esc(t.image)}" alt="" style="max-width:100%;border-radius:8px"></p>` : '';
    const html = `${img}<p>${textToHtml(text)}</p><p><a href="${registerLink(d)}" style="display:inline-block;background:#101418;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:700">Register now</a></p>`;
    out.push(await log(e, d, 'invitation', 'email', d.email, text, await sendEmail({ to: d.email, subject: fill(t.subject, e, d), text, html })));
  }
  if (t.channels.wa && d.phone) {
    const params = [d.name, e.name, longDate(e.event_date), e.venue, registerLink(d)];
    out.push(await log(e, d, 'invitation', 'whatsapp', d.phone, fill(t.wa, e, d),
      await sendWhatsApp({ to: d.phone, template: process.env.WA_TPL_INVITE || 'event_invitation', params, headerImage: t.image || undefined })));
  }
  return out;
}

export async function sendApprovalRequest(e: EventRow, d: Delegate, approvers: string[]) {
  const text = `New registration for ${e.name} is waiting for approval:\n\n${d.name}\n${d.designation ? d.designation + ', ' : ''}${d.company}\n${d.email} · ${d.phone}\n\nApprove or reject: ${APP_URL}/approvals`;
  for (const a of approvers) {
    await log(e, d, 'approval_request', 'email', a, text,
      await sendEmail({ to: a, subject: `Approval needed: ${d.name} (${d.company})`, text, html: `<p>${textToHtml(text)}</p>` }));
  }
}

export async function sendConfirmation(e: EventRow, d: Delegate) {
  if (!d.qr) return [];
  const out: SendResult[] = [];
  const when = `${longDate(e.event_date)}, ${eventWhen(e)}`;
  if (d.email && confirmViaMailchimp()) {
    const note = `Confirmation + QR pass handed to Mailchimp (tag "${confirmTag()}"); the Mailchimp journey sends it from the audience sender.`;
    let r: SendResult;
    try { await queueConfirmation(e, d); r = { status: 'sent', providerId: 'mailchimp-journey' }; }
    catch (err) { r = { status: 'failed', error: (err as Error).message }; }
    out.push(await log(e, d, 'confirmation', 'email', d.email, note, r));
  } else if (d.email) {
    const text = `Dear ${d.name},\n\nThank you for registering for ${e.name} hosted by Team Computers${e.partner ? ` in partnership with ${e.partner}` : ''}. We are pleased to confirm your registration.\n\nDate: ${when}\nVenue: ${placeOf(e)}\n\nShow the QR code below at the check-in desk; your badge prints automatically.\nYour pass online: ${passLink(d)}\n\nAdd to calendar: ${googleCalendar(e)}\n\nSee you there,\nTeam Computers Events`;
    const html = `<p>Dear ${esc(d.name)},</p><p>Your place at <b>${esc(e.name)}</b> is confirmed.</p>
<table style="font-size:15px"><tr><td style="color:#666;padding-right:12px">Date</td><td><b>${esc(when)}</b></td></tr><tr><td style="color:#666">Venue</td><td><b>${esc(placeOf(e))}</b></td></tr></table>
<p style="text-align:center"><img src="cid:qr" alt="Your QR pass" width="240" height="240"><br><code>${esc(d.qr)}</code></p>
<p>Show this QR code at the check-in desk; your badge prints automatically. <a href="${passLink(d)}">Open your pass</a>.</p>
<p><a href="${googleCalendar(e)}">Add to Google Calendar</a> · <a href="${outlookCalendar(e)}">Outlook</a> · <a href="${icsLink(d)}">Apple / other (.ics)</a></p>`;
    out.push(await log(e, d, 'confirmation', 'email', d.email, text, await sendEmail({
      to: d.email, subject: `Confirmed: ${e.name} — your QR pass`, text, html,
      images: [{ name: 'qr', type: 'image/png', content: await qrPng(d.qr) }],
      attachments: [{ name: 'event.ics', type: 'text/calendar', content: Buffer.from(icsFile(e, d)).toString('base64') }],
    })));
  }
  if (d.phone) {
    const params = [d.name, e.name, when, e.venue, passLink(d)];
    out.push(await log(e, d, 'confirmation', 'whatsapp', d.phone, `Hi ${d.name}, your place at *${e.name}* is confirmed.\n${when}, ${placeOf(e)}\n\nShow your QR pass at the check-in desk:\n${passLink(d)}`,
      await sendWhatsApp({ to: d.phone, template: process.env.WA_TPL_CONFIRM || 'registration_confirmed', params, headerImage: `${APP_URL}/api/qr/${d.token}` })));
  }
  return out;
}

export async function sendReminder(e: EventRow, d: Delegate, key: 't2' | 'day', r: Reminder) {
  if (d.status !== 'approved' || !d.qr) return [];
  const out: SendResult[] = [];
  const text = fill(r.text, e, d);
  const kind = key === 't2' ? 'reminder_t2' : 'reminder_day';
  if (r.email && d.email) {
    const html = `<p>${textToHtml(text)}</p><p style="text-align:center"><img src="cid:qr" alt="Your QR pass" width="220" height="220"><br><code>${esc(d.qr)}</code></p><p><b>${esc(longDate(e.event_date))}</b>, ${esc(eventWhen(e))}<br>${esc(placeOf(e))}</p>`;
    out.push(await log(e, d, kind, 'email', d.email, text, await sendEmail({
      to: d.email, subject: key === 't2' ? `In two days: ${e.name}` : `Today: ${e.name}`, text, html,
      images: [{ name: 'qr', type: 'image/png', content: await qrPng(d.qr) }],
    })));
  }
  if (r.wa && d.phone) {
    const tpl = key === 't2' ? process.env.WA_TPL_REMINDER_T2 || 'reminder_two_days' : process.env.WA_TPL_REMINDER_DAY || 'reminder_event_day';
    out.push(await log(e, d, kind, 'whatsapp', d.phone, text, await sendWhatsApp({
      to: d.phone, template: tpl, params: [d.name, e.name, `${longDate(e.event_date)}, ${eventWhen(e)}`, e.venue, passLink(d)],
      headerImage: `${APP_URL}/api/qr/${d.token}`,
    })));
  }
  return out;
}
