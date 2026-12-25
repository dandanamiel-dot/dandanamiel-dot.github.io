import { randomUUID } from 'node:crypto';
import { q, one, tx } from './db';
import { getSettings, isLive } from './settings';
import { contentVariables, type Variable } from './template';
import { sendTemplate, TwilioError } from './twilio';
import { errorText, OPT_OUT_CODES, RETRY_CODES } from './errors';

export type Audience = { all: boolean; include: string[]; exclude: string[] };
const AUDIENCE = `from contacts c where
  ($1::boolean or exists (select 1 from group_members m where m.contact_id=c.id and m.group_id = any($2::uuid[])))
  and not exists (select 1 from group_members m where m.contact_id=c.id and m.group_id = any($3::uuid[]))`;

export async function audienceCount(a: Audience) {
  const r = await one(`select count(*) filter (where status='subscribed')::int as ok,
    count(*) filter (where status='pending')::int as pending, count(*) filter (where status='opted_out')::int as opted ${AUDIENCE}`,
    [a.all, a.include, a.exclude]);
  return r as { ok: number; pending: number; opted: number };
}

/** מפעיל (או מפעיל מחדש) את תהליך הרקע של התפוצה. run_key מבטל תהליך קודם שעדיין ישן. */
export async function launch(campaignId: string) {
  const key = randomUUID();
  await q('update campaigns set run_key=$2, progress_at=now(), status_note=$3 where id=$1', [campaignId, key, '']);
  const [{ start }, { campaignWorkflow }] = await Promise.all([import('workflow/api'), import('@/workflows/campaign')]);
  await start(campaignWorkflow, [campaignId, key]);
}

export async function scheduleOf(id: string, key: string) {
  const c = await one("select scheduled_at, status from campaigns where id=$1 and run_key=$2 and status in ('scheduled','sending')", [id, key]);
  if (!c) return { active: false, at: null };
  return { active: true, at: c.status === 'scheduled' && c.scheduled_at > new Date() ? (c.scheduled_at as Date).toISOString() : null };
}

/** מקפיא את רשימת הנמענים ברגע השליחה, כך שמי שהסיר את עצמו בינתיים לא יקבל. */
export async function begin(id: string, key: string): Promise<boolean> {
  return tx(async (query) => {
    const [c] = await query('select * from campaigns where id=$1 and run_key=$2 for update', [id, key]);
    if (!c || !['scheduled', 'sending'].includes(c.status)) return false;
    if (c.status === 'sending') return true;
    await query(`insert into recipients (campaign_id, contact_id, phone, name)
      select $4, c.id, c.phone, c.name ${AUDIENCE} and c.status='subscribed' on conflict do nothing`,
      [c.all_contacts, c.include_groups, c.exclude_groups, id]);
    await query("update campaigns set status='sending', started_at=now(), progress_at=now() where id=$1", [id]);
    return true;
  });
}

const BATCH = 40, PARALLEL = 10;
export type BatchResult = { done: boolean; waitMs?: number };

export async function sendBatch(id: string, key: string): Promise<BatchResult> {
  const c = await one(`select c.*, t.body, t.content_sid, t.status as template_status, t.buttons, t.image_id as template_image
    from campaigns c join templates t on t.id=c.template_id where c.id=$1 and c.run_key=$2 and c.status='sending'`, [id, key]);
  if (!c) return { done: true };
  if (!c.is_demo && !isLive()) return fail(id, 'החיבור ל-Twilio נותק באמצע השליחה');
  if (!c.is_demo && c.template_status !== 'approved') return fail(id, 'הטמפלייט כבר לא מאושר על ידי מטא');

  let room = BATCH;
  if (!c.is_demo) {
    // מכסת מטא: לקוחות שונים שקיבלו מאיתנו הודעה ב-24 השעות האחרונות
    const { dailyLimit } = await getSettings();
    const used = await one(`select count(distinct r.phone)::int as n, min(r.sent_at) as oldest from recipients r join campaigns c on c.id=r.campaign_id
      where not c.is_demo and r.sent_at > now() - interval '24 hours' and r.status <> 'failed'`);
    room = Math.min(BATCH, dailyLimit - used!.n);
    if (room <= 0) {
      const left = await one("select 1 from recipients where campaign_id=$1 and status='pending' limit 1", [id]);
      if (!left) return { done: true };
      const waitMs = Math.max(10 * 60_000, Math.min(6 * 3600_000, new Date(used!.oldest).getTime() + 864e5 - Date.now()));
      await q('update campaigns set status_note=$2, progress_at=$3 where id=$1',
        [id, `הגעתם למכסה היומית של וואטסאפ (${dailyLimit.toLocaleString('he-IL')} לקוחות). השליחה תמשיך לבד כשהמכסה תתפנה`, new Date(Date.now() + waitMs)]);
      return { done: false, waitMs };
    }
  }

  // תפיסה אטומית: כל נמען עובר ל-sending לפני הקריאה ל-Twilio, ולכן אף אחד לא מקבל את ההודעה פעמיים
  const rows = await q(`update recipients r set status='sending' where r.id in (
      select id from recipients where campaign_id=$1 and status='pending' order by id limit $2 for update skip locked)
    returning r.id, r.phone, r.contact_id`, [id, room]);
  if (!rows.length) return { done: true };
  const people = new Map((await q('select id, name, business, city, status from contacts where id = any($1::uuid[])', [rows.map((r) => r.contact_id).filter(Boolean)])).map((p) => [p.id, p]));
  const image = c.image_id || c.template_image;
  const imageFile = image ? `${image}.jpg` : null;

  let backoff = false, fatal = '';
  const one1 = async (r: any) => {
    const p = people.get(r.contact_id);
    if (fatal || backoff) return void (await q("update recipients set status='pending' where id=$1", [r.id]));
    if (p?.status !== 'subscribed') return void (await q("update recipients set status='skipped', error_message='הוסר מהרשימה לפני השליחה' where id=$1", [r.id]));
    try {
      if (c.is_demo) await simulate(r.id);
      else {
        const sid = await sendTemplate(r.phone, c.content_sid, contentVariables(c.body, c.values, p as any, imageFile), r.id);
        // ייתכן שעדכון הסטטוס מ-Twilio הגיע לפני השורה הזו, ולכן לא דורסים סטטוס מתקדם יותר
        await q("update recipients set sid=$2, sent_at=coalesce(sent_at, now()), status=case when status='sending' then 'queued' else status end where id=$1", [r.id, sid]);
      }
    } catch (e) {
      if (e instanceof TwilioError) {
        if (e.status === 429 || e.code === '63018') { backoff = true; return void (await q("update recipients set status='pending' where id=$1", [r.id])); }
        if (e.status === 401 || e.status === 403 || ['20003', '90010', '63007'].includes(e.code)) { fatal = e.message; return void (await q("update recipients set status='pending' where id=$1", [r.id])); }
        if (e.status < 500) {
          await q("update recipients set status='failed', error_code=$2, error_message=$3 where id=$1", [r.id, e.code, errorText(e.code, e.message)]);
          if (OPT_OUT_CODES.includes(e.code)) await markOptedOut(r.contact_id);
          return;
        }
      }
      // ניתוק או תקלת שרת: לא יודעים אם ההודעה יצאה. לא שולחים שוב כדי לא להכפיל. אם יצאה, עדכון הסטטוס יתקן את זה.
      await q("update recipients set status='unknown', error_message='לא התקבל אישור שליחה מ-Twilio' where id=$1 and status='sending'", [r.id]);
    }
  };
  for (let i = 0; i < rows.length; i += PARALLEL) await Promise.all(rows.slice(i, i + PARALLEL).map(one1));
  await q("update campaigns set progress_at=now(), status_note='' where id=$1", [id]);
  if (fatal) return fail(id, `Twilio דחתה את השליחה: ${fatal}`);
  return backoff ? { done: false, waitMs: 60_000 } : { done: false };
}

export async function finish(id: string, key: string) {
  await q("update recipients set status='unknown', error_message='השליחה נקטעה לפני שהתקבל אישור' where campaign_id=$1 and status='sending'", [id]);
  await q("update campaigns set status='done', finished_at=now(), status_note='' where id=$1 and run_key=$2 and status='sending'", [id, key]);
}
async function fail(id: string, note: string): Promise<BatchResult> {
  await q("update campaigns set status='failed', status_note=$2, finished_at=now() where id=$1", [id, note]);
  return { done: true };
}
export async function markOptedOut(contactId: string | null) {
  if (contactId) await q("update contacts set status='opted_out', opted_out_at=now() where id=$1 and status<>'opted_out'", [contactId]);
}
async function simulate(recipientId: string) {
  const n = parseInt(recipientId.slice(0, 4), 16) % 100;
  const status = n < 4 ? 'failed' : n < 14 ? 'sent' : n < 40 ? 'delivered' : 'read';
  await q(`update recipients set status=$2, sent_at=now(), delivered_at=case when $2 in ('delivered','read') then now() end,
    read_at=case when $2='read' then now() end, error_code=case when $2='failed' then '63003' end,
    error_message=case when $2='failed' then 'המספר לא נמצא בוואטסאפ' end where id=$1`, [recipientId, status]);
}

// ---- עדכוני סטטוס מ-Twilio ----
const RANK: Record<string, number> = { pending: 0, sending: 0, unknown: 0, queued: 1, sent: 2, delivered: 3, read: 4 };
export async function applyStatus(p: { recipientId?: string | null; sid: string; status: string; code?: string; message?: string }) {
  const status = { accepted: 'queued', scheduled: 'queued', queued: 'queued', sending: 'queued', sent: 'sent', delivered: 'delivered', read: 'read', failed: 'failed', undelivered: 'failed' }[p.status];
  if (!status) return;
  await q("update messages set status=$2, error_code=$3 where sid=$1 and direction='out' and status not in ('read')", [p.sid, status, p.code ?? null]);
  const r = await one(p.recipientId ? 'select id, status, contact_id from recipients where id=$1 and (sid is null or sid=$2)' : 'select id, status, contact_id from recipients where sid=$2 and $1::text is null', [p.recipientId ?? null, p.sid]);
  if (!r) return;
  if (status === 'failed') {
    if (['delivered', 'read'].includes(r.status)) return;
    await q("update recipients set status='failed', sid=$2, error_code=$3, error_message=$4 where id=$1", [r.id, p.sid, p.code ?? null, errorText(p.code, p.message)]);
    if (p.code && OPT_OUT_CODES.includes(p.code)) await markOptedOut(r.contact_id);
    return;
  }
  // עדכונים יכולים להגיע לא לפי הסדר, אז הסטטוס רק מתקדם
  const allowed = Object.keys(RANK).filter((k) => RANK[k] < RANK[status]);
  await q(`update recipients set status=$2, sid=$3, error_code=null, error_message=null, sent_at=coalesce(sent_at, now()),
      delivered_at=case when $4 >= 3 then coalesce(delivered_at, now()) else delivered_at end,
      read_at=case when $4 >= 4 then coalesce(read_at, now()) else read_at end
    where id=$1 and status = any($5)`, [r.id, status, p.sid, RANK[status], allowed]);
}

export async function retryFailed(id: string) {
  const rows = await q("update recipients set status='pending', sid=null, error_code=null, error_message=null, sent_at=null where campaign_id=$1 and status='failed' and error_code = any($2) returning id", [id, RETRY_CODES]);
  if (!rows.length) return 0;
  await q("update campaigns set status='sending', finished_at=null where id=$1", [id]);
  await launch(id);
  return rows.length;
}
export type { Variable };
