import twilio from 'twilio';
import { handleInbound } from '@/lib/inbound';
import { normalizePhone } from '@/lib/phone';
import { verified } from '@/lib/webhook';

export async function POST(req: Request) {
  const p = await verified(req);
  if (!p) return new Response('forbidden', { status: 403 });
  const twiml = new twilio.twiml.MessagingResponse();
  const from = normalizePhone((p.From ?? '').replace('whatsapp:', ''));
  if (from) {
    const reply = await handleInbound({
      from, sid: p.MessageSid, body: p.Body ?? p.ButtonText ?? '', payload: p.ButtonPayload ?? '', profile: p.ProfileName ?? '',
      mediaUrl: p.MediaUrl0, mediaType: p.MediaContentType0, repliedTo: p.OriginalRepliedMessageSid,
    });
    if (reply) twiml.message(reply);
  }
  return new Response(twiml.toString(), { headers: { 'Content-Type': 'text/xml' } });
}
