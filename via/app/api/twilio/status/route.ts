import { applyStatus } from '@/lib/send';
import { isUuid } from '@/lib/db';
import { verified } from '@/lib/webhook';

export async function POST(req: Request) {
  const p = await verified(req);
  if (!p) return new Response('forbidden', { status: 403 });
  const r = new URL(req.url).searchParams.get('r');
  const status = (p.EventType === 'READ' ? 'read' : p.MessageStatus || p.SmsStatus || '').toLowerCase();
  await applyStatus({ recipientId: isUuid(r) ? r : null, sid: p.MessageSid, status, code: p.ErrorCode, message: p.ChannelStatusMessage || p.ErrorMessage });
  return new Response(null, { status: 204 });
}
