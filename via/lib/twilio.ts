import { appUrl, senderNumber } from './settings';

export class TwilioError extends Error {
  status: number; code: string;
  constructor(status: number, code: string, message: string) { super(message); this.status = status; this.code = code; }
}

async function call(method: string, url: string, body?: unknown, form = false): Promise<any> {
  const sid = process.env.TWILIO_ACCOUNT_SID!, token = process.env.TWILIO_AUTH_TOKEN!;
  const res = await fetch(url, {
    method,
    headers: {
      Authorization: 'Basic ' + Buffer.from(`${sid}:${token}`).toString('base64'),
      ...(body ? { 'Content-Type': form ? 'application/x-www-form-urlencoded' : 'application/json' } : {}),
    },
    body: body ? (form ? new URLSearchParams(body as Record<string, string>) : JSON.stringify(body)) : undefined,
    signal: AbortSignal.timeout(20_000),
    cache: 'no-store',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new TwilioError(res.status, String(data.code ?? ''), data.message ?? `Twilio ${res.status}`);
  return data;
}
const messagesUrl = () => `https://api.twilio.com/2010-04-01/Accounts/${process.env.TWILIO_ACCOUNT_SID}/Messages.json`;

export async function sendTemplate(to: string, contentSid: string, vars: Record<string, string>, recipientId?: string): Promise<string> {
  const r = await call('POST', messagesUrl(), {
    From: `whatsapp:${senderNumber()}`, To: `whatsapp:${to}`, ContentSid: contentSid, ContentVariables: JSON.stringify(vars),
    StatusCallback: `${appUrl()}/api/twilio/status${recipientId ? `?r=${recipientId}` : ''}`,
  }, true);
  return r.sid;
}
export async function sendText(to: string, body: string): Promise<string> {
  const r = await call('POST', messagesUrl(), {
    From: `whatsapp:${senderNumber()}`, To: `whatsapp:${to}`, Body: body, StatusCallback: `${appUrl()}/api/twilio/status`,
  }, true);
  return r.sid;
}

const CONTENT = 'https://content.twilio.com/v1/Content';
export const createContent = async (payload: unknown): Promise<string> => (await call('POST', CONTENT, payload)).sid;
export const submitApproval = (sid: string, name: string, category: string) =>
  call('POST', `${CONTENT}/${sid}/ApprovalRequests/whatsapp`, { name, category });
export const deleteContent = (sid: string) => call('DELETE', `${CONTENT}/${sid}`);
export async function fetchApproval(sid: string): Promise<{ status: string; reason: string; category: string }> {
  const w = (await call('GET', `${CONTENT}/${sid}/ApprovalRequests`)).whatsapp ?? {};
  return { status: String(w.status ?? 'unsubmitted'), reason: String(w.rejection_reason ?? ''), category: String(w.category ?? '') };
}

const SENDERS = 'https://messaging.twilio.com/v2/Channels/Senders';
export async function findSender(): Promise<any | null> {
  const r = await call('GET', `${SENDERS}?Channel=whatsapp&PageSize=100`);
  return (r.senders ?? []).find((s: any) => s.sender_id === `whatsapp:${senderNumber()}`) ?? null;
}
export const inboundUrl = () => `${appUrl()}/api/twilio/inbound`;
export const connectWebhook = (sid: string) =>
  call('POST', `${SENDERS}/${sid}`, { webhook: {
    callback_url: inboundUrl(), callback_method: 'POST', status_callback_url: `${appUrl()}/api/twilio/status`, status_callback_method: 'POST',
  } });

/** "2K Customers/24hr", "TIER_1K", "Unlimited" → מספר לקוחות ב-24 שעות */
export function parseLimit(s: string): number | null {
  if (/unlimited/i.test(s)) return 1_000_000;
  const m = s.match(/([\d.,]+)\s*([KM])?/i);
  if (!m) return null;
  const n = parseFloat(m[1].replace(/,/g, '')) * ({ K: 1e3, M: 1e6 }[m[2]?.toUpperCase() ?? ''] ?? 1);
  return n >= 50 ? Math.round(n) : null;
}
