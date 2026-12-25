import Link from 'next/link';
import { notFound } from 'next/navigation';
import { bulkContacts, saveContact } from '@/app/actions';
import { Act, Form, Tag } from '@/components/ui';
import { requireUser } from '@/lib/auth';
import { isUuid, one, q } from '@/lib/db';
import { date, dateTime } from '@/lib/format';
import { CONTACT_STATUS, RECIPIENT_STATUS } from '@/lib/labels';
import { displayPhone } from '@/lib/phone';

export default async function Contact({ params }: { params: Promise<{ id: string }> }) {
  const u = await requireUser(), { id } = await params, isNew = id === 'new', edit = u.role !== 'viewer';
  const c = isNew ? null : isUuid(id) ? await one('select * from contacts where id=$1', [id]) : null;
  if (!isNew && !c) notFound();
  const history = c ? await q('select c.id, c.name, r.status, r.sent_at, r.error_message from recipients r join campaigns c on c.id=r.campaign_id where r.contact_id=$1 order by r.sent_at desc nulls last limit 20', [id]) : [];
  const groups = c ? await q('select g.id, g.name from groups g join group_members m on m.group_id=g.id where m.contact_id=$1 order by g.name', [id]) : [];
  return (<>
    <div className="head"><div><h1>{c ? c.name || displayPhone(c.phone) : 'לקוח חדש'}</h1>{c && <p><Tag v={CONTACT_STATUS[c.status]} /></p>}</div>{c && <Link className="btn" href={`/inbox/${id}`}>לשיחה</Link>}</div>
    <div className="cols">
      <section className="panel">
        <Form action={saveContact} submit={c ? 'שמירה' : 'הוספת הלקוח'} done="הפרטים נשמרו">
          <input type="hidden" name="id" value={c?.id ?? ''} />
          <div className="grid2">
            <label className="f">שם<input name="name" defaultValue={c?.name} /></label>
            <label className="f">טלפון נייד<input name="phone" type="tel" required dir="ltr" defaultValue={c ? displayPhone(c.phone) : ''} /></label>
            <label className="f">שם העסק<input name="business" defaultValue={c?.business} /></label>
            <label className="f">עיר<input name="city" defaultValue={c?.city} /></label>
          </div>
          <label className="f">תגיות<input name="tags" defaultValue={c?.tags.join(', ')} placeholder="סיטונאי, מלונות, צפון" /><small>מופרדות בפסיקים. עוזרות לסנן ולבנות קבוצות</small></label>
          <label className="f">הערות<textarea name="notes" defaultValue={c?.notes} style={{ minHeight: 70 }} /></label>
          {!c && <label className="check"><input type="checkbox" name="consent" /><span>הלקוח אישר לקבל הודעות מ-Via בוואטסאפ</span></label>}
        </Form>
      </section>
      {c && <aside className="stack">
        <section className="panel"><h2>אישור דיוור</h2><div className="stack" style={{ gap: 10 }}>
          {c.status === 'subscribed' && <p>{c.consent_source}{c.consent_at && `, ${date(c.consent_at)}`}</p>}
          {c.status === 'pending' && <p>אין תיעוד שהלקוח אישר לקבל הודעות, ולכן הוא לא ייכלל בתפוצות.</p>}
          {c.status === 'opted_out' && <p>הוסר{c.opted_out_at && ` ב-${date(c.opted_out_at)}`}. כדי להצטרף שוב, הלקוח צריך לשלוח "הצטרפות" בוואטסאפ.</p>}
          {edit && c.status === 'pending' && <Act run={bulkContacts.bind(null, [id], 'consent', 'אישור ישיר מהלקוח')} confirm="לסמן שהלקוח אישר לקבל הודעות?">סימון שהתקבל אישור</Act>}
          {edit && c.status !== 'opted_out' && <Act className="link danger" run={bulkContacts.bind(null, [id], 'optout', '')} confirm="להסיר את הלקוח מכל התפוצות?">הסרה מדיוור</Act>}
        </div></section>
        <section className="panel"><h2>קבוצות</h2><p className="row">{groups.length ? groups.map((g) => <Link key={g.id} className="chip" href={`/groups/${g.id}`}>{g.name}</Link>) : <span className="muted">לא שייך לאף קבוצה</span>}</p></section>
        <section className="panel"><h2>תפוצות שקיבל</h2><div className="stack" style={{ gap: 10 }}>{history.length ? history.map((h, i) => <div key={i} className="row between"><Link href={`/campaigns/${h.id}`}>{h.name}</Link><span><Tag v={RECIPIENT_STATUS[h.status]} /> <span className="small muted">{h.sent_at && dateTime(h.sent_at)}</span></span></div>) : <p className="muted">עוד לא נשלחה אליו תפוצה</p>}</div></section>
      </aside>}
    </div>
  </>);
}
