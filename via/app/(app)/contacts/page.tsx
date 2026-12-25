import type { Metadata } from 'next';
import Link from 'next/link';
import { People } from '@/components/people';
import { requireUser } from '@/lib/auth';
import { q } from '@/lib/db';
import { listPeople } from '@/lib/people';
export const metadata: Metadata = { title: 'לקוחות' };
export default async function Contacts({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const u = await requireUser(), { status } = await searchParams, edit = u.role !== 'viewer';
  const [people, groups] = await Promise.all([listPeople(), q<{ id: string; name: string }>('select id, name from groups order by name')]);
  return (<>
    <div className="head"><div><h1>לקוחות</h1><p>תפוצות נשלחות רק ללקוחות במצב "מאשר דיוור".</p></div>
      <div className="row"><a className="btn" href="/api/export?type=contacts">ייצוא לאקסל</a>{edit && <><Link className="btn" href="/contacts/new">הוספה ידנית</Link><Link className="btn primary" href="/contacts/import">ייבוא אנשי קשר</Link></>}</div></div>
    {people.length ? <People people={people} groups={groups} mode="manage" status={status} canEdit={edit} />
      : <div className="panel empty"><b>הרשימה עוד ריקה</b><p>אפשר להביא את אנשי הקשר ישר מהטלפון, מקובץ אקסל או בהדבקה.</p>{edit && <p><Link className="btn primary" href="/contacts/import">ייבוא אנשי קשר</Link></p>}</div>}
  </>);
}
