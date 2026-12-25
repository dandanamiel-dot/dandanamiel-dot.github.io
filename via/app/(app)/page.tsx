import Link from 'next/link';
import { DailyChart } from '@/components/chart';
import { Tag } from '@/components/ui';
import { one } from '@/lib/db';
import { dateTime, num, pct, usd } from '@/lib/format';
import { CAMPAIGN_STATUS } from '@/lib/labels';
import { getSettings, isLive } from '@/lib/settings';
import { campaigns, overview } from '@/lib/stats';

export default async function Home() {
  const [{ totals: t, daily, people }, list, s, setup] = await Promise.all([
    overview(30), campaigns(6), getSettings(),
    one(`select (select count(*) from groups)::int as groups, (select count(*) from templates where status='approved' and not archived and is_demo=$1)::int as approved,
      (select count(*) from templates where status='pending' and not archived)::int as pending`, [!isLive()]),
  ]);
  const steps: [boolean, string, string, string][] = [
    [isLive() && !!s.sender?.webhookOk && s.sender.status.startsWith('ONLINE'), 'חיבור מספר הוואטסאפ', '/settings', 'חיבור'],
    [people.subscribed > 0, 'הוספת לקוחות שאישרו דיוור', '/contacts/import', 'ייבוא'],
    [setup!.groups > 0, 'יצירת קבוצה ראשונה', '/groups', 'יצירה'],
    [setup!.approved > 0, setup!.pending ? 'טמפלייט מאושר (ממתין למטא)' : 'טמפלייט מאושר על ידי מטא', '/templates', 'טמפלייטים'],
    [list.length > 0, 'שליחת תפוצה ראשונה', '/campaigns/new', 'שליחה'],
  ];
  const left = steps.filter(([d]) => !d).length;
  return (
    <>
      <div className="head"><div><h1>תמונת מצב</h1><p>30 הימים האחרונים</p></div><Link className="btn primary" href="/campaigns/new">תפוצה חדשה</Link></div>
      <div className="stack">
        {left > 0 && <section className="panel"><h2>{left === 1 ? 'נשאר צעד אחד' : `נשארו ${left} צעדים`} כדי להשלים את ההקמה</h2>
          <ol className="steps">{steps.map(([d, l, h, a], i) => <li key={h} className={d ? 'done' : ''}><span className="dot">{d ? '✓' : i + 1}</span><span className={d ? 'muted' : ''}>{l}</span>{!d && <Link className="btn sm" href={h}>{a}</Link>}</li>)}</ol></section>}
        <dl className="stats">
          <div><dt>הודעות שנשלחו</dt><dd>{num(t.sent)}</dd></div>
          <div><dt>נמסרו</dt><dd>{pct(t.delivered, t.sent + t.failed)}</dd><small>{num(t.delivered)} הודעות</small></div>
          <div><dt>נקראו</dt><dd>{pct(t.read, t.delivered)}</dd><small>מתוך מה שנמסר</small></div>
          <div><dt>השיבו</dt><dd>{num(t.replied)}</dd><small>{num(people.recent_out)} ביקשו הסרה</small></div>
          <div><dt>עלות משוערת</dt><dd>{usd(t.cost)}</dd><small>Twilio ומטא יחד</small></div>
        </dl>
        <section className="panel"><h2>מסירה וקריאה לפי יום</h2><DailyChart data={daily} /></section>
        <div className="cols">
          <section className="panel flush"><h2>תפוצות אחרונות</h2>
            {list.length ? <div className="tablewrap"><table className="cards"><thead><tr><th>שם</th><th>מצב</th><th>מועד</th><th>נשלחו</th><th>נקראו</th></tr></thead>
              <tbody>{list.map((c) => <tr key={c.id}><td><Link href={`/campaigns/${c.id}`}>{c.name}</Link></td><td><Tag v={CAMPAIGN_STATUS[c.status]} /></td><td className="num">{dateTime(c.started_at ?? c.scheduled_at ?? c.created_at)}</td><td className="num" data-l="נשלחו">{num(c.sent)}</td><td className="num hide">{pct(c.read, c.delivered)}</td></tr>)}</tbody></table></div>
              : <p className="empty">עוד לא נשלחה תפוצה.</p>}</section>
          <section className="panel"><h2>רשימת הלקוחות</h2>
            <div className="stack" style={{ gap: 8 }}>
              <div className="row between"><span>מאשרים דיוור</span><b className="num">{num(people.subscribed)}</b></div>
              <div className="bar" aria-hidden><i style={{ width: `${people.all ? (people.subscribed / people.all) * 100 : 0}%` }} /></div>
              <div className="row between muted"><Link href="/contacts?status=pending">חסר אישור</Link><span className="num">{num(people.pending)}</span></div>
              <div className="row between muted"><Link href="/contacts?status=opted_out">הוסרו</Link><span className="num">{num(people.opted_out)}</span></div>
            </div></section>
        </div>
      </div>
    </>
  );
}
