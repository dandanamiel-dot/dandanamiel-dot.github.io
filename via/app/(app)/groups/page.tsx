import type { Metadata } from 'next';
import Link from 'next/link';
import { saveGroup } from '@/app/actions';
import { Form } from '@/components/ui';
import { requireUser } from '@/lib/auth';
import { q } from '@/lib/db';
import { num } from '@/lib/format';
export const metadata: Metadata = { title: 'קבוצות' };
export default async function Groups() {
  const u = await requireUser();
  const groups = await q(`select g.*, count(m.contact_id)::int as n, count(c.id) filter (where c.status='subscribed')::int as ok
    from groups g left join group_members m on m.group_id=g.id left join contacts c on c.id=m.contact_id group by g.id order by g.name`);
  return (<>
    <div className="head"><div><h1>קבוצות</h1><p>לקוח יכול להיות בכמה קבוצות. גם אם שולחים לכולן יחד, הוא מקבל הודעה אחת.</p></div></div>
    <div className="cols">
      <section className="panel flush">{groups.length ? <div className="tablewrap"><table className="cards"><thead><tr><th>קבוצה</th><th>לקוחות</th><th>מאשרים דיוור</th><th><span className="sr">פעולה</span></th></tr></thead>
        <tbody>{groups.map((g) => <tr key={g.id}><td><Link href={`/groups/${g.id}`}>{g.name}</Link>{g.description && <div className="small muted">{g.description}</div>}</td><td className="num" data-l="לקוחות">{num(g.n)}</td><td className="num" data-l="מאשרים">{num(g.ok)}</td><td>{g.ok > 0 && u.role !== 'viewer' && <Link className="btn sm" href={`/campaigns/new?group=${g.id}`}>שליחה לקבוצה</Link>}</td></tr>)}</tbody></table></div>
        : <div className="empty"><b>אין עדיין קבוצות</b><p>למשל: סיטונאים, חנויות בצפון, בתי מלון, לקוחות מצעים.</p></div>}</section>
      {u.role !== 'viewer' && <section className="panel"><h2>קבוצה חדשה</h2><Form action={saveGroup} submit="יצירה ובחירת לקוחות"><label className="f">שם<input name="name" required maxLength={80} /></label><label className="f">תיאור<input name="description" placeholder="לא חובה" /></label></Form></section>}
    </div>
  </>);
}
