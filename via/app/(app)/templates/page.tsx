import type { Metadata } from 'next';
import Link from 'next/link';
import { archiveTemplate, syncTemplates } from '@/app/actions';
import { Bubble } from '@/components/bubble';
import { Act, Tag } from '@/components/ui';
import { requireUser } from '@/lib/auth';
import { q } from '@/lib/db';
import { CATEGORY, TEMPLATE_STATUS } from '@/lib/labels';
import { isLive } from '@/lib/settings';
export const metadata: Metadata = { title: 'טמפלייטים' };
export default async function Templates() {
  const u = await requireUser(), edit = u.role !== 'viewer', live = isLive();
  const list = await q('select * from templates where not archived and is_demo=$1 order by created_at desc', [!live]);
  return (<>
    <div className="head"><div><h1>טמפלייטים</h1><p>וואטסאפ מאפשרת לשלוח תפוצה רק בנוסח שמטא אישרה מראש. כותבים כאן, והאפליקציה שולחת לאישור ומציגה את התשובה.</p></div>
      <div className="row">{live && list.length > 0 && <Act run={syncTemplates} done="עודכן">בדיקת אישורים</Act>}{edit && <Link className="btn primary" href="/templates/new">טמפלייט חדש</Link>}</div></div>
    {list.length ? <div className="half">{list.map((t) => <article key={t.id} className="panel stack" style={{ gap: 12 }}>
      <div className="row between"><div><h2>{t.name}</h2><span className="small muted">{CATEGORY[t.category]}</span></div><Tag v={TEMPLATE_STATUS[t.status]} /></div>
      {t.status === 'rejected' && <p className="err small">{t.rejection_reason || 'מטא לא ציינה סיבה.'} אי אפשר לערוך נוסח שנדחה. צרו טמפלייט חדש עם התיקון.</p>}
      <Bubble body={t.body} footer={t.footer} buttons={t.buttons} image={t.image_id && `/m/${t.image_id}.jpg`} highlight />
      {edit && <div className="row between">{t.status === 'approved' ? <Link className="btn sm" href={`/campaigns/new?template=${t.id}`}>שליחת תפוצה</Link> : <span />}<Act className="link danger" run={archiveTemplate.bind(null, t.id)} confirm={`למחוק את "${t.name}"? אי אפשר לשחזר, וכדי להשתמש בו שוב יידרש אישור חדש.`}>מחיקה</Act></div>}
    </article>)}</div>
      : <div className="panel empty"><b>אין עדיין טמפלייטים</b><p>יש נוסחים מוכנים למלאי חדש, חזרה למלאי, מבצע, קטלוג ושעות בחג.</p>{edit && <p><Link className="btn primary" href="/templates/new">בחירת נוסח</Link></p>}</div>}
  </>);
}
