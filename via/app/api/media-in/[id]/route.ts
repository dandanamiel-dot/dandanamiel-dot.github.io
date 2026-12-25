import { currentUser } from '@/lib/auth';
import { isUuid, one } from '@/lib/db';

const SAFE = /^(image\/(jpeg|png|webp|gif)|application\/pdf|audio\/|video\/)/;
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await currentUser())) return new Response('unauthorized', { status: 401 });
  const { id } = await params;
  const m = isUuid(id) ? await one('select media_url, media_type from messages where id=$1', [id]) : null;
  if (!m?.media_url || new URL(m.media_url).hostname !== 'api.twilio.com') return new Response('not found', { status: 404 });
  const auth = Buffer.from(`${process.env.TWILIO_ACCOUNT_SID}:${process.env.TWILIO_AUTH_TOKEN}`).toString('base64');
  const res = await fetch(m.media_url, { headers: { Authorization: `Basic ${auth}` } });
  if (!res.ok) return new Response('not available', { status: 502 });
  const ok = SAFE.test(m.media_type ?? '');
  return new Response(res.body, { headers: {
    'Content-Type': ok ? m.media_type : 'application/octet-stream', 'Content-Disposition': ok ? 'inline' : 'attachment', 'Cache-Control': 'private, max-age=3600',
  } });
}
