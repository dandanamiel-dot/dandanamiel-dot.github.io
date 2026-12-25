import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { DailyChart } from '@/components/chart';
import { Print } from '@/components/print';
import { CampaignTable } from '@/components/report';
import { Results } from '@/components/results';
import { one } from '@/lib/db';
import { date, dateTime } from '@/lib/format';
import { getSettings } from '@/lib/settings';
import { campaignCounts, campaigns, failures, overview } from '@/lib/stats';
export const metadata: Metadata = { title: 'דוח תפוצות', robots: { index: false }, referrer: 'no-referrer' };
export default async function Shared({ params }: { params: Promise<{ token: string }> }) {
  const l = await one('select l.*, c.name, c.started_at from report_links l left join campaigns c on c.id=l.campaign_id where l.token=$1 and l.expires_at > now()', [(await params).token]);
  if (!l) notFound();
  const s = await getSettings();
  const [counts, fails, period, list] = await Promise.all([l.campaign_id ? campaignCounts(l.campaign_id) : null, l.campaign_id ? failures(l.campaign_id) : [], l.days ? overview(l.days) : null, l.days ? campaigns(500, l.days) : []]);
  return (
    <main className="main" style={{ margin: '0 auto' }}><div className="stack">
      <div className="head" style={{ marginBottom: 6 }}><div><p className="brand" style={{ padding: 0 }}><b>{s.businessName}</b></p><h1>{l.name ?? `תפוצות וואטסאפ, ${l.days} הימים האחרונים`}</h1><p>{l.started_at ? `נשלחה ב-${dateTime(l.started_at)}` : `נכון ל-${date(new Date())}`}</p></div><Print /></div>
      <Results c={counts ?? period!.totals} />
      {period && l.days <= 90 && <section className="panel"><h2>מסירה וקריאה לפי יום</h2><DailyChart data={period.daily} /></section>}
      {period && <section className="panel flush"><h2>תפוצות</h2><CampaignTable list={list} /></section>}
      {fails.length > 0 && <section className="panel"><h2>למה נכשלו הודעות</h2><ul>{fails.map((f, i) => <li key={i}>{f.reason}: <b className="num">{f.n}</b></li>)}</ul></section>}
    </div></main>);
}
