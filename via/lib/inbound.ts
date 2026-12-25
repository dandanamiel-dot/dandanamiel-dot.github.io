import { one, q } from './db';
import { getSettings } from './settings';
import { isJoin, isOptOut } from './template';

export type Inbound = { from: string; sid: string; body: string; payload: string; profile: string; mediaUrl?: string; mediaType?: string; repliedTo?: string };

/** מטפל בהודעה נכנסת ומחזיר תשובה אוטומטית, אם צריך. */
export async function handleInbound(m: Inbound): Promise<string | null> {
  const c = (await one(`insert into contacts (phone, name, source, last_inbound_at) values ($1,$2,'פנה בוואטסאפ',now())
    on conflict (phone) do update set last_inbound_at=now(), name=case when contacts.name='' then excluded.name else contacts.name end
    returning id, status`, [m.from, m.profile.slice(0, 120)]))!;
  const fresh = await one(`insert into messages (contact_id, direction, body, media_url, media_type, sid) values ($1,'in',$2,$3,$4,$5)
    on conflict (sid) do nothing returning id`, [c.id, m.body, m.mediaUrl ?? null, m.mediaType ?? null, m.sid]);
  if (!fresh) return null; // Twilio שלחה את אותה הודעה פעמיים

  await q(`update recipients set replied_at=coalesce(replied_at, now()) where id = (
    select id from recipients where contact_id=$1 and (($2::text is not null and sid=$2) or ($2::text is null and sent_at > now() - interval '72 hours'))
    order by sent_at desc limit 1)`, [c.id, m.repliedTo ?? null]);

  const s = await getSettings();
  if (isOptOut(m.body, m.payload)) {
    await q("update contacts set status='opted_out', opted_out_at=now() where id=$1", [c.id]);
    return s.optOutReply;
  }
  if (isJoin(m.body)) {
    await q("update contacts set status='subscribed', consent_source='הצטרפות עצמית בוואטסאפ', consent_at=now(), opted_out_at=null where id=$1", [c.id]);
    return s.joinReply;
  }
  await q('update contacts set unread=unread+1 where id=$1', [c.id]);
  return null;
}
