import type { Metadata } from 'next';
import Link from 'next/link';
import { revokeReport } from '@/app/actions';
import { DailyChart } from '@/components/chart';
import { Print } from '@/components/print';
import { CampaignTable } from '@/components/report';
import { Results } from '@/components/results';
import { ShareReport } from '@/components/share-report';
import { Act } from '@/components/ui';
import { requireUser } from '@/lib/auth';
import { q } from '@/lib/db';
import { date } from '@/lib/format';
import { appUrl } from '@/lib/settings';
import { campaigns, overview } from '@/lib/stats';
export const metadata: Metadata = { title: 'דוחות' };
const RANGES: [number, string][] = [[7, 'שבוע'], [30, '30 יום'], [90, '90 יום'], [365, 'שנה']];
export default async function Reports({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const u = await requireUser(), want = Number((await searchParams).days), days = RANGES.some(([d]) => d === want) ? want : 30;
  const [o, list, links] = await Promise.all([overview(days), campaigns(500, days), q('select l.id, l.token, l.expires_at, l.days, c.name from report_links l left join campaigns c on c.id=l.campaign_id where l.expires_at > now() order by l.created_at desc limit 50')]);
  return (<>
    <div className="head"><h1>דוחות</h1><div className="row noprint"><Print /><a className="btn" href={`/api/export?type=period&days=${days}`}>ייצוא לאקסל</a></div></div>
    <div className="stack">
      <nav className="tabs noprint" aria-label="תקופה">{RANGES.map(([d, l]) => <Link key={d} href={`/reports?days=${d}`} aria-current={d === days ? 'page' : undefined}>{l}</Link>)}</nav>
      <Results c={o.totals} />
      {days <= 90 && <section className="panel"><h2>מסירה וקריאה לפי יום</h2><DailyChart data={o.daily} /></section>}
      <section className="panel flush"><h2>תפוצות בתקופה</h2><CampaignTable list={list} link /></section>
      <div className="half noprint">
        {u.role !== 'viewer' && <section className="panel"><h2>שיתוף הדוח</h2><ShareReport key={days} days={days} title={`Via: דוח תפוצות, ${RANGES.find(([d]) => d === days)![1]}`} /></section>}
        {links.length > 0 && <section className="panel"><h2>קישורים פעילים</h2><div className="stack" style={{ gap: 10 }}>{links.map((l) => <div key={l.id} className="row between"><a href={`${appUrl()}/r/${l.token}`} target="_blank" rel="noreferrer">{l.name ?? `דוח ${RANGES.find(([d]) => d === l.days)?.[1] ?? ''}`}</a><span className="row"><span className="small muted">עד {date(l.expires_at)}</span>{u.role !== 'viewer' && <Act className="link danger" run={revokeReport.bind(null, l.id)} confirm="לבטל את הקישור? מי שקיבל אותו לא יוכל לפתוח את הדוח.">ביטול</Act>}</span></div>)}</div></section>}
      </div>
    </div></>);
}
