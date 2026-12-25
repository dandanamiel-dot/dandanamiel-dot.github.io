import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cancelCampaign, resumeCampaign, retryCampaign } from '@/app/actions';
import { Bubble } from '@/components/bubble';
import { LiveRefresh } from '@/components/live-refresh';
import { Results } from '@/components/results';
import { ShareReport } from '@/components/share-report';
import { Act, Tag } from '@/components/ui';
import { requireUser } from '@/lib/auth';
import { isUuid, one, q } from '@/lib/db';
import { canRetry } from '@/lib/errors';
import { dateTime, num } from '@/lib/format';
import { CAMPAIGN_STATUS, RECIPIENT_STATUS } from '@/lib/labels';
import { displayPhone } from '@/lib/phone';
import { audienceCount } from '@/lib/send';
import { campaignCounts, failures } from '@/lib/stats';
import { renderBody } from '@/lib/template';

const FILTERS: [string, string, string[]][] = [['', 'כולם', []], ['read', 'קראו', ['read']], ['delivered', 'נמסר, לא נקרא', ['delivered']], ['failed', 'נכשלו', ['failed', 'unknown']], ['replied', 'השיבו', []], ['skipped', 'דולגו', ['skipped']]];
export default async function Campaign({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ show?: string; page?: string }> }) {
  const u = await requireUser(), { id } = await params, sp = await searchParams, edit = u.role !== 'viewer';
  const c = isUuid(id) ? await one(`select c.*, t.name as template, t.body, t.footer, t.buttons, t.image_id as t_image, u.name as author from campaigns c join templates t on t.id=c.template_id left join users u on u.id=c.created_by where c.id=$1`, [id]) : null;
  if (!c) notFound();
  const f = FILTERS.find(([k]) => k === sp.show) ?? FILTERS[0], page = Math.max(1, Number(sp.page) || 1), SIZE = 100;
  const [n, fails, rows, names, aud] = await Promise.all([campaignCounts(id), failures(id),
    q(`select id, contact_id, name, phone, status, error_code, error_message, read_at, delivered_at, sent_at, replied_at from recipients where campaign_id=$1 and (cardinality($2::text[])=0 or status=any($2)) and ($3::boolean is false or replied_at is not null) order by replied_at desc nulls last, sent_at desc nulls last, name limit $4 offset $5`, [id, f[2], f[0] === 'replied', SIZE + 1, (page - 1) * SIZE]),
    q('select id, name from groups where id = any($1::uuid[])', [[...c.include_groups, ...c.exclude_groups]]), c.status === 'scheduled' ? audienceCount({ all: c.all_contacts, include: c.include_groups, exclude: c.exclude_groups }) : null]);
  const g = (ids: string[]) => ids.map((i) => names.find((x) => x.id === i)?.name ?? 'קבוצה שנמחקה').join(', ');
  const active = ['scheduled', 'sending'].includes(c.status), old = Date.now() - 600_000;
  const stuck = c.status === 'failed' || (c.status === 'sending' && +c.progress_at < old) || (c.status === 'scheduled' && +(c.scheduled_at ?? c.created_at) < old);
  const progress = n.total ? Math.round(((n.total - n.waiting) / n.total) * 100) : 0, retry = fails.filter((x) => canRetry(x.error_code)).reduce((a, x) => a + x.n, 0);
  const image = c.image_id || c.t_image;
  return (<>
    {(c.status === 'sending' || (active && !(c.scheduled_at > new Date()))) && <LiveRefresh every={4000} />}
    <div className="head"><div><h1>{c.name}</h1><p><Tag v={CAMPAIGN_STATUS[c.status]} /> <span className="num">{dateTime(c.started_at ?? c.scheduled_at ?? c.created_at)}</span>{c.author && `, ${c.author}`}</p></div>
      <div className="row noprint">{edit && active && <Act className="btn danger" run={cancelCampaign.bind(null, id)} confirm={c.status === 'sending' ? 'לעצור את השליחה? מי שכבר קיבל את ההודעה, קיבל.' : 'לבטל את התפוצה המתוזמנת?'}>{c.status === 'sending' ? 'עצירת השליחה' : 'ביטול התפוצה'}</Act>}
        {edit && stuck && <Act run={resumeCampaign.bind(null, id)}>המשך השליחה</Act>}{edit && <Link className="btn" href={`/campaigns/new?copy=${id}`}>שכפול</Link>}{n.total > 0 && <a className="btn" href={`/api/export?type=campaign&id=${id}`}>ייצוא לאקסל</a>}</div></div>
    <div className="stack">
      {c.status_note && <p className={c.status === 'failed' ? 'err' : 'warn'}>{c.status_note}</p>}
      {c.is_demo && <p className="warn">תפוצת הדגמה. שום הודעה לא יצאה, והתוצאות מדומות.</p>}
      {c.status === 'sending' && n.total > 0 && <div className="panel"><div className="row between" style={{ marginBottom: 8 }}><span>נשלחו {num(n.total - n.waiting)} מתוך {num(n.total)}</span><b className="num">{progress}%</b></div><div className="bar" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${progress}%` }} /></div></div>}
      {aud ? <p className="panel">תישלח ל-{num(aud.ok)} לקוחות. הרשימה תתעדכן עד רגע השליחה, כך שמי שיתווסף לקבוצה או יבקש הסרה בינתיים יילקח בחשבון.</p> : n.total > 0 && <Results c={n} />}
      <div className="cols">
        <div className="stack">
          {fails.length > 0 && <section className="panel"><div className="row between"><h2>למה נכשלו הודעות</h2>{edit && c.status === 'done' && retry > 0 && <Act className="btn sm" run={retryCampaign.bind(null, id)} confirm={`לנסות שוב לשלוח ל-${retry} לקוחות?`}>ניסיון חוזר ({retry})</Act>}</div><ul style={{ marginTop: 10 }}>{fails.map((x, i) => <li key={i}>{x.reason}: <b className="num">{x.n}</b></li>)}</ul></section>}
          {n.total > 0 && <section className="panel flush"><nav className="tabs" aria-label="סינון נמענים">{FILTERS.map(([k, l]) => <Link key={k} href={`/campaigns/${id}${k ? `?show=${k}` : ''}`} aria-current={f[0] === k ? 'page' : undefined} scroll={false}>{l}</Link>)}</nav>
            {rows.length ? <div className="tablewrap"><table className="cards"><thead><tr><th>לקוח</th><th>טלפון</th><th>מצב</th><th>עדכון אחרון</th></tr></thead><tbody>{rows.slice(0, SIZE).map((r) => <tr key={r.id}><td>{r.contact_id ? <Link href={`/contacts/${r.contact_id}`}>{r.name || 'ללא שם'}</Link> : r.name}</td><td><span className="ltr num">{displayPhone(r.phone)}</span></td><td><Tag v={RECIPIENT_STATUS[r.status]} />{r.replied_at && <span className="chip" style={{ marginInlineStart: 6 }}>השיב</span>}{r.error_message && <div className="small muted">{r.error_message}</div>}</td><td className="num hide">{(r.read_at ?? r.delivered_at ?? r.sent_at) && dateTime(r.read_at ?? r.delivered_at ?? r.sent_at)}</td></tr>)}</tbody></table></div> : <p className="empty">אין לקוחות במצב הזה.</p>}
            {(page > 1 || rows.length > SIZE) && <div className="row between" style={{ padding: 14 }}>{page > 1 ? <Link href={`?show=${f[0]}&page=${page - 1}`}>הקודמים</Link> : <span />}{rows.length > SIZE && <Link href={`?show=${f[0]}&page=${page + 1}`}>הבאים</Link>}</div>}</section>}
        </div>
        <aside className="stack">
          <Bubble body={renderBody(c.body, c.values, { name: 'דנה', business: 'בית הטקסטיל', city: 'חיפה' })} footer={c.footer} buttons={c.buttons} image={image && `/m/${image}.jpg`} />
          <section className="panel small"><p><b>נשלח אל:</b> {c.all_contacts ? 'כל הלקוחות' : g(c.include_groups)}</p>{c.exclude_groups.length > 0 && <p><b>מלבד:</b> {g(c.exclude_groups)}</p>}<p><b>טמפלייט:</b> {c.template}</p></section>
          {edit && n.total > 0 && !active && <section className="panel noprint"><h2>שיתוף הדוח</h2><ShareReport campaignId={id} title={`דוח תפוצה: ${c.name}`} /></section>}
        </aside>
      </div>
    </div>
  </>);
}
