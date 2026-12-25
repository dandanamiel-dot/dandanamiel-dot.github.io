import { isUuid, one } from '@/lib/db';

// ציבורי בכוונה: מטא מורידה מכאן את התמונה של ההודעה. הכתובת אקראית ולא ניתנת לניחוש.
export async function GET(_: Request, { params }: { params: Promise<{ file: string }> }) {
  const id = (await params).file.replace(/\.jpg$/, '');
  const m = isUuid(id) ? await one('select mime, bytes from media where id=$1', [id]) : null;
  if (!m) return new Response('not found', { status: 404 });
  return new Response(new Uint8Array(m.bytes), { headers: { 'Content-Type': m.mime, 'Cache-Control': 'public, max-age=31536000, immutable' } });
}
