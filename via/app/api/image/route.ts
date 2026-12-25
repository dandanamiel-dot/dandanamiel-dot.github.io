import { currentUser } from '@/lib/auth';
import { one } from '@/lib/db';

// הדפדפן כבר כיווץ את התמונה ל-JPEG. כאן מוודאים שזה באמת JPEG ובגודל סביר.
export async function POST(req: Request) {
  const u = await currentUser();
  if (!u || u.role === 'viewer') return Response.json({ error: 'אין הרשאה' }, { status: 403 });
  if (new URL(req.headers.get('origin') ?? 'http://x').host !== req.headers.get('host')) return Response.json({ error: 'אין הרשאה' }, { status: 403 });
  const bytes = Buffer.from(await req.arrayBuffer());
  if (bytes.length > 4_000_000) return Response.json({ error: 'התמונה גדולה מדי' }, { status: 413 });
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return Response.json({ error: 'קובץ התמונה לא תקין' }, { status: 400 });
  const r = await one('insert into media (mime, bytes) values ($1,$2) returning id', ['image/jpeg', bytes]);
  return Response.json({ id: r!.id });
}
