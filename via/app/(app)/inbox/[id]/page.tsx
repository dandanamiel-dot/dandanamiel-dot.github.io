import Link from 'next/link';
import { notFound } from 'next/navigation';
import { LiveRefresh } from '@/components/live-refresh';
import { Reply } from '@/components/reply';
import { requireUser } from '@/lib/auth';
import { isUuid, one, q } from '@/lib/db';
import { errorText } from '@/lib/errors';
import { dateTime } from '@/lib/format';
import { displayPhone } from '@/lib/phone';
import { renderBody } from '@/lib/template';
export default async function Thread({ params }: { params: Promise<{ id: string }> }) {
  const u = await requireUser(), { id } = await params;
  const c = isUuid(id) ? await one("select *, last_inbound_at > now() - interval '24 hours' as open from contacts where id=$1", [id]) : null;
  if (!c) notFound();
  const [msgs, sent] = await Promise.all([q('select * from (select * from messages where contact_id=$1 order by created_at desc limit 200) x order by created_at', [id]),
    q("select r.id, r.sent_at as created_at, t.body, c.values, c.name as campaign from recipients r join campaigns c on c.id=r.campaign_id join templates t on t.id=c.template_id where r.contact_id=$1 and not c.is_demo and r.status in ('queued','sent','delivered','read') order by r.sent_at desc limit 50", [id])]);
  const all = [...msgs.map((m) => ({ ...m, campaign: null })), ...sent.map((s) => ({ ...s, direction: 'out', body: renderBody(s.body, s.values, c as any) }))].sort((a: any, b: any) => +a.created_at - +b.created_at) as any[];
  return (<><LiveRefresh every={8000} />
    <div className="head"><div><h1>{c.name || displayPhone(c.phone)}</h1><p>{c.business && `${c.business}, `}<span className="ltr">{displayPhone(c.phone)}</span></p></div><Link className="btn" href={`/contacts/${id}`}>כרטיס לקוח</Link></div>
    <div className="stack" style={{ maxWidth: 760 }}>
      <div className="panel flush"><div className="thread">{all.length ? all.map((m) => <div key={m.id} className={`msg ${m.direction}`}>{m.campaign && <div className="small muted">תפוצה: {m.campaign}</div>}{m.media_url && <div><a href={`/api/media-in/${m.id}`} target="_blank" rel="noreferrer">פתיחת הקובץ המצורף</a></div>}{m.body}<time>{dateTime(m.created_at)}{m.status === 'failed' && ` · לא נשלחה: ${errorText(m.error_code)}`}</time></div>) : <p className="muted">עוד אין הודעות עם הלקוח הזה.</p>}</div></div>
      <Reply id={id} open={!!c.open} canEdit={u.role !== 'viewer'} />
    </div></>);
}
