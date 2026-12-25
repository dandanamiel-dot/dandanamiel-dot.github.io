import writeXlsxFile from 'write-excel-file/node';
import { currentUser } from '@/lib/auth';
import { isUuid, one, q } from '@/lib/db';
import { CATEGORY, CONTACT_STATUS, RECIPIENT_STATUS } from '@/lib/labels';
import { displayPhone } from '@/lib/phone';
import { campaigns } from '@/lib/stats';

type Cell = { value: string | number; type: StringConstructor | NumberConstructor; fontWeight?: 'bold' };
const when = (d: Date | null) => (d ? d.toLocaleString('he-IL', { timeZone: 'Asia/Jerusalem' }) : '');

export async function GET(req: Request) {
  if (!(await currentUser())) return new Response('unauthorized', { status: 401 });
  const p = new URL(req.url).searchParams, type = p.get('type');
  let head: string[], rows: (string | number)[][], name: string;
  if (type === 'contacts') {
    name = 'לקוחות'; head = ['שם', 'טלפון', 'עסק', 'עיר', 'תגיות', 'מצב', 'מקור האישור', 'תאריך אישור', 'הערות'];
    rows = (await q('select * from contacts order by name')).map((c) => [c.name, displayPhone(c.phone), c.business, c.city, c.tags.join(', '), CONTACT_STATUS[c.status][0], c.consent_source, when(c.consent_at), c.notes]);
  } else if (type === 'campaign' && isUuid(p.get('id'))) {
    const c = await one('select name from campaigns where id=$1', [p.get('id')]);
    if (!c) return new Response('not found', { status: 404 });
    name = c.name; head = ['שם', 'טלפון', 'מצב', 'נשלחה', 'נמסרה', 'נקראה', 'השיב', 'סיבת כישלון'];
    rows = (await q('select * from recipients where campaign_id=$1 order by name', [p.get('id')])).map((r) => [r.name, displayPhone(r.phone), RECIPIENT_STATUS[r.status][0], when(r.sent_at), when(r.delivered_at), when(r.read_at), when(r.replied_at), r.error_message ?? '']);
  } else if (type === 'period') {
    const days = Math.min(365, Math.max(1, Number(p.get('days')) || 30));
    name = `תפוצות ${days} יום`; head = ['תפוצה', 'מועד', 'טמפלייט', 'סוג', 'נשלחו', 'נמסרו', 'נקראו', 'השיבו', 'נכשלו', 'עלות משוערת ($)'];
    rows = (await campaigns(5000, days)).map((c) => [c.name, when(c.started_at), c.template, CATEGORY[c.category], c.sent, c.delivered, c.read, c.replied, c.failed, Math.round(c.cost * 100) / 100]);
  } else return new Response('bad request', { status: 400 });

  const cell = (v: string | number): Cell => (typeof v === 'number' ? { value: v, type: Number } : { value: v ?? '', type: String });
  const data = [head.map((h) => ({ ...cell(h), fontWeight: 'bold' as const })), ...rows.map((r) => r.map(cell))];
  const file = await writeXlsxFile(data as any, { columns: head.map((_, i) => ({ width: i < 2 ? 24 : 18 })), rightToLeft: true, stickyRowsCount: 1 } as any).toBuffer();
  return new Response(new Uint8Array(file), { headers: { 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(name)}.xlsx`, 'Cache-Control': 'no-store' } });
}
