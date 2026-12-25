import type { Metadata } from 'next';
import Link from 'next/link';
import { LiveRefresh } from '@/components/live-refresh';
import { requireUser } from '@/lib/auth';
import { q } from '@/lib/db';
import { dateTime } from '@/lib/format';
import { displayPhone } from '@/lib/phone';
export const metadata: Metadata = { title: 'הודעות נכנסות' };
export default async function Inbox() {
  await requireUser();
  const list = await q(`select c.id, c.name, c.phone, c.business, c.unread, m.body, m.direction, m.media_type, m.created_at from contacts c
    join lateral (select * from messages where contact_id=c.id order by created_at desc limit 1) m on true order by (c.unread>0) desc, m.created_at desc limit 200`);
  return (<><LiveRefresh every={15000} />
    <div className="head"><div><h1>הודעות נכנסות</h1><p>תשובות של לקוחות לתפוצות ופניות ישירות למספר של Via.</p></div></div>
    <div className="panel flush">{list.length ? <table className="cards"><thead><tr><th>לקוח</th><th>מועד</th><th>הודעה אחרונה</th></tr></thead><tbody>{list.map((c) => <tr key={c.id}>
      <td><Link href={`/inbox/${c.id}`}>{c.name || <span className="ltr">{displayPhone(c.phone)}</span>}</Link>{c.unread > 0 && <span className="count" style={{ marginInlineStart: 8 }}>{c.unread}</span>}<div className="small muted">{c.business}</div></td><td className="num small muted">{dateTime(c.created_at)}</td>
      <td style={{ gridColumn: '1 / -1' }}><Link href={`/inbox/${c.id}`} className={c.unread ? 'plain' : 'plain muted'}>{c.direction === 'out' && 'אתם: '}{c.body.slice(0, 110) || (c.media_type ? 'קובץ מצורף' : '')}</Link></td></tr>)}</tbody></table>
      : <div className="empty"><b>אין עדיין הודעות</b><p>כשלקוח ישיב לתפוצה, התשובה תופיע כאן.</p></div>}</div></>);
}
