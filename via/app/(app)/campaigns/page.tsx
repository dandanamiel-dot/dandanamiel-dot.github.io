import type { Metadata } from 'next';
import Link from 'next/link';
import { Tag } from '@/components/ui';
import { requireUser } from '@/lib/auth';
import { dateTime, num, pct } from '@/lib/format';
import { CAMPAIGN_STATUS } from '@/lib/labels';
import { campaigns } from '@/lib/stats';
export const metadata: Metadata = { title: 'תפוצות' };
export default async function Campaigns() {
  const u = await requireUser(), list = await campaigns(200);
  return (<>
    <div className="head"><h1>תפוצות</h1>{u.role !== 'viewer' && <Link className="btn primary" href="/campaigns/new">תפוצה חדשה</Link>}</div>
    <div className="panel flush">{list.length ? <div className="tablewrap"><table className="cards"><thead><tr><th>שם</th><th>מצב</th><th>מועד</th><th>טמפלייט</th><th>נשלחו</th><th>נמסרו</th><th>נקראו</th><th>השיבו</th></tr></thead>
      <tbody>{list.map((c) => <tr key={c.id}><td><Link href={`/campaigns/${c.id}`}>{c.name}</Link></td><td><Tag v={CAMPAIGN_STATUS[c.status]} /></td><td className="num">{dateTime(c.started_at ?? c.scheduled_at ?? c.created_at)}</td><td className="hide">{c.template}</td><td className="num" data-l="נשלחו">{num(c.sent)}</td><td className="num hide">{pct(c.delivered, c.sent + c.failed)}</td><td className="num hide">{pct(c.read, c.delivered)}</td><td className="num hide">{num(c.replied)}</td></tr>)}</tbody></table></div>
      : <div className="empty"><b>עוד לא נשלחה תפוצה</b><p>בוחרים נוסח מאושר, קבוצה ומועד, ושולחים.</p></div>}</div>
  </>);
}
