import { q, one } from './db';
import { isLive } from './settings';

const COUNTS = `count(r.id) filter (where r.status not in ('skipped'))::int as total,
  count(r.id) filter (where r.status in ('queued','sent','delivered','read'))::int as sent,
  count(r.id) filter (where r.status in ('delivered','read'))::int as delivered,
  count(r.id) filter (where r.status='read')::int as read,
  count(r.id) filter (where r.status='failed')::int as failed,
  count(r.id) filter (where r.status in ('pending','sending'))::int as waiting,
  count(r.replied_at)::int as replied,
  coalesce(sum(c.unit_cost) filter (where r.status in ('queued','sent','delivered','read')),0)::float as cost`;
export type Counts = { total: number; sent: number; delivered: number; read: number; failed: number; waiting: number; replied: number; cost: number };

// בלי חיבור ל-Twilio מציגים את נתוני ההדגמה. אחרי החיבור הם נעלמים מכל הסטטיסטיקות.
export const demoFlag = () => !isLive();

export async function campaigns(limit = 100, days?: number) {
  return q(`select c.id, c.name, c.status, c.status_note, c.scheduled_at, c.started_at, c.created_at, c.progress_at, t.name as template, t.category, ${COUNTS}
    from campaigns c join templates t on t.id=c.template_id left join recipients r on r.campaign_id=c.id
    where c.is_demo=$1 and ($3::int is null or c.started_at > now() - make_interval(days => $3::int))
    group by c.id, t.id order by coalesce(c.scheduled_at, c.created_at) desc limit $2`, [demoFlag(), limit, days ?? null]);
}
export async function campaignCounts(id: string) {
  return (await one<Counts>(`select ${COUNTS} from campaigns c left join recipients r on r.campaign_id=c.id where c.id=$1`, [id]))!;
}
export async function overview(days: number) {
  const totals = (await one<Counts>(`select ${COUNTS} from recipients r join campaigns c on c.id=r.campaign_id
    where c.is_demo=$1 and c.started_at > now() - make_interval(days => $2::int)`, [demoFlag(), days]))!;
  const daily = await q<{ day: string; delivered: number; read: number }>(`select to_char(d.day,'YYYY-MM-DD') as day,
      count(r.id) filter (where r.status in ('delivered','read'))::int as delivered, count(r.id) filter (where r.status='read')::int as read
    from generate_series((now() at time zone 'Asia/Jerusalem')::date - ($2::int - 1), (now() at time zone 'Asia/Jerusalem')::date, interval '1 day') as d(day)
    left join (recipients r join campaigns c on c.id=r.campaign_id and c.is_demo=$1) on (r.sent_at at time zone 'Asia/Jerusalem')::date = d.day::date
    group by d.day order by d.day`, [demoFlag(), days]);
  const people = (await one(`select count(*)::int as all, count(*) filter (where status='subscribed')::int as subscribed, count(*) filter (where status='pending')::int as pending,
    count(*) filter (where status='opted_out')::int as opted_out, count(*) filter (where opted_out_at > now() - make_interval(days => $1::int))::int as recent_out, coalesce(sum(unread),0)::int as unread from contacts`, [days]))!;
  return { totals, daily, people };
}
export async function failures(campaignId: string) {
  return q(`select coalesce(error_message,'סיבה לא ידועה') as reason, error_code, count(*)::int as n from recipients where campaign_id=$1 and status='failed' group by 1,2 order by n desc`, [campaignId]);
}
