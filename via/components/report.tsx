import Link from 'next/link';
import { dateTime, num, pct } from '@/lib/format';
/** טבלת תפוצות לדוח תקופתי. בלי link היא מתאימה גם לדוח ציבורי. */
export function CampaignTable({ list, link }: { list: any[]; link?: boolean }) {
  if (!list.length) return <p className="empty">לא נשלחו תפוצות בתקופה הזו.</p>;
  return <div className="tablewrap"><table><thead><tr><th>תפוצה</th><th>מועד</th><th>נשלחו</th><th>נמסרו</th><th>נקראו</th><th>השיבו</th></tr></thead>
    <tbody>{list.map((c) => <tr key={c.id}><td>{link ? <Link href={`/campaigns/${c.id}`}>{c.name}</Link> : c.name}</td><td className="num">{dateTime(c.started_at)}</td><td className="num">{num(c.sent)}</td><td className="num">{pct(c.delivered, c.sent + c.failed)}</td><td className="num">{pct(c.read, c.delivered)}</td><td className="num">{num(c.replied)}</td></tr>)}</tbody></table></div>;
}
