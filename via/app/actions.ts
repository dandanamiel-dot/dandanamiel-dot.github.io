'use server';
import { randomBytes } from 'node:crypto';
import { headers } from 'next/headers';
import { redirect, unstable_rethrow } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { audit, checkPassword, createSession, endSession, hashPassword, requireAdmin, requireEditor, requireUser, safeEqual, UserError, type Role } from '@/lib/auth';
import { isUuid, one, q, tx } from '@/lib/db';
import { normalizePhone } from '@/lib/phone';
import { audienceCount, launch, retryFailed, type Audience } from '@/lib/send';
import { appUrl, getSettings, isLive, saveSettings, type Settings } from '@/lib/settings';
import { buildContent, contentVariables, CONTACT_FIELDS, metaName, tokensIn, validateTemplate, type TemplateInput } from '@/lib/template';
import * as tw from '@/lib/twilio';
import { errorText } from '@/lib/errors';
import type { Draft } from '@/lib/import';

export type Result<T = object> = ({ ok: true } & T) | { ok?: false; error: string };
async function run<T extends object>(fn: () => Promise<T | void>): Promise<Result<T>> {
  try {
    const r = await fn();
    revalidatePath('/', 'layout');
    return { ok: true, ...(r ?? {}) } as Result<T>;
  } catch (e) {
    unstable_rethrow(e);
    if (e instanceof UserError) return { error: e.message };
    if (e instanceof tw.TwilioError) return { error: `Twilio: ${errorText(e.code, e.message)}` };
    console.error(e);
    return { error: 'משהו השתבש. נסו שוב, ואם זה חוזר פנו למי שמתחזק את המערכת' };
  }
}
const str = (v: unknown, max = 200) => String(v ?? '').trim().slice(0, max);
const uuids = (a: unknown) => (Array.isArray(a) ? a.filter(isUuid) : []);
const need = (cond: unknown, msg: string) => { if (!cond) throw new UserError(msg); };

// ---- כניסה ומשתמשים ----
export async function login(_: unknown, f: FormData) {
  return run(async () => {
    const email = str(f.get('email')).toLowerCase();
    const ip = ((await headers()).get('x-forwarded-for') ?? '').split(',')[0].trim();
    const keys = [`e:${email}`, `i:${ip}`];
    await q("delete from login_failures where at < now() - interval '1 day'");
    const worst = await one("select max(n)::int as n from (select count(*) as n from login_failures where key = any($1) and at > now() - interval '15 minutes' group by key) x", [keys]);
    need((worst?.n ?? 0) < 8, 'יותר מדי ניסיונות. נסו שוב בעוד רבע שעה');
    const u = await one('select id, password_hash from users where email=$1', [email]);
    const good = u ? await checkPassword(str(f.get('password')), u.password_hash) : (await hashPassword('x'), false);
    if (!good) { for (const k of keys) await q('insert into login_failures (key) values ($1)', [k]); throw new UserError('האימייל או הסיסמה לא נכונים'); }
    await q('delete from login_failures where key=$1', [keys[0]]);
    await createSession(u!.id);
    redirect('/');
  });
}
export async function logout() { await endSession(); redirect('/login'); }

function userFields(f: FormData) {
  const name = str(f.get('name')), email = str(f.get('email')).toLowerCase(), password = str(f.get('password'));
  need(name, 'צריך למלא שם');
  need(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), 'כתובת האימייל לא תקינה');
  need(password.length >= 10, 'הסיסמה צריכה להכיל לפחות 10 תווים');
  return { name, email, password };
}
export async function setupFirstAdmin(_: unknown, f: FormData) {
  return run(async () => {
    need(process.env.SETUP_KEY, 'SETUP_KEY לא מוגדר בשרת');
    need(safeEqual(str(f.get('key')), process.env.SETUP_KEY!), 'קוד ההתקנה לא נכון');
    const u = userFields(f);
    const hash = await hashPassword(u.password);
    const row = await tx(async (query) => {
      await query('lock table users in exclusive mode');
      need(!(await query('select 1 from users limit 1')).length, 'כבר קיים מנהל. היכנסו דרך מסך הכניסה');
      return (await query("insert into users (email, name, password_hash, role) values ($1,$2,$3,'admin') returning id", [u.email, u.name, hash]))[0];
    });
    await createSession(row.id);
    redirect('/guide');
  });
}
export async function addUser(_: unknown, f: FormData) {
  return run(async () => {
    const me = await requireAdmin();
    const u = userFields(f);
    const role = str(f.get('role')) as Role;
    need(['admin', 'editor', 'viewer'].includes(role), 'הרשאה לא תקינה');
    const r = await one('insert into users (email, name, password_hash, role) values ($1,$2,$3,$4) on conflict do nothing returning id', [u.email, u.name, await hashPassword(u.password), role]);
    need(r, 'כבר יש משתמש עם האימייל הזה');
    await audit(me, 'הוסיף משתמש', u.name);
  });
}
export async function removeUser(id: string) {
  return run(async () => {
    const me = await requireAdmin();
    need(id !== me.id, 'אי אפשר למחוק את עצמך');
    const [u] = await q('delete from users where id=$1 returning name', [id]);
    await audit(me, 'מחק משתמש', u?.name);
  });
}
export async function changePassword(_: unknown, f: FormData) {
  return run(async () => {
    const me = await requireUser();
    const next = str(f.get('next'));
    need(next.length >= 10, 'הסיסמה צריכה להכיל לפחות 10 תווים');
    const u = await one('select password_hash from users where id=$1', [me.id]);
    need(await checkPassword(str(f.get('current')), u!.password_hash), 'הסיסמה הנוכחית לא נכונה');
    await q('update users set password_hash=$2 where id=$1', [me.id, await hashPassword(next)]);
    await q('delete from sessions where user_id=$1', [me.id]);
    await createSession(me.id);
  });
}

// ---- לקוחות ----
const tagList = (v: unknown) => [...new Set((Array.isArray(v) ? v : String(v ?? '').split(',')).map((t) => str(t, 40)).filter(Boolean))].slice(0, 20);

export async function saveContact(_: unknown, f: FormData) {
  return run(async () => {
    const me = await requireEditor();
    const id = str(f.get('id'));
    const phone = normalizePhone(f.get('phone'));
    need(phone, 'מספר הטלפון לא תקין');
    const vals = [phone, str(f.get('name'), 120), str(f.get('business'), 120), str(f.get('city'), 80), tagList(f.get('tags')), str(f.get('notes'), 1000)];
    const dup = await one('select id from contacts where phone=$1', [phone]);
    need(!dup || dup.id === id, 'כבר קיים לקוח עם המספר הזה');
    if (id) await q('update contacts set phone=$1, name=$2, business=$3, city=$4, tags=$5, notes=$6 where id=$7', [...vals, id]);
    else {
      const ok = f.get('consent') === 'on';
      const c = await one(`insert into contacts (phone, name, business, city, tags, notes, status, consent_source, consent_at, source)
        values ($1,$2,$3,$4,$5,$6,$7,$8,$9,'הוזן ידנית') returning id`, [...vals, ok ? 'subscribed' : 'pending', ok ? `אושר על ידי ${me.name}` : '', ok ? new Date() : null]);
      redirect(`/contacts/${c!.id}`);
    }
  });
}

export async function importContacts(p: { rows: Draft[]; source: string; consent: boolean; consentNote: string; groupId: string; newGroup: string; tag: string }) {
  return run(async () => {
    const me = await requireEditor();
    need(Array.isArray(p.rows) && p.rows.length > 0, 'לא נבחרו אנשי קשר');
    need(p.rows.length <= 5000, 'אפשר לייבא עד 5,000 אנשי קשר בכל פעם');
    const seen = new Set<string>();
    const rows = p.rows.flatMap((r) => {
      const phone = normalizePhone(r.phone);
      if (!phone || seen.has(phone)) return [];
      seen.add(phone);
      return [{ phone, name: str(r.name, 120), business: str(r.business, 120), city: str(r.city, 80), notes: str(r.notes, 1000), tags: tagList([...(r.tags ?? []), p.tag]) }];
    });
    const note = `${str(p.consentNote) || 'אישור קיים'} (סומן בייבוא על ידי ${me.name})`;
    return tx(async (query) => {
      // לקוח קיים: משלימים רק שדות ריקים. מי שהוסר נשאר מוסר גם אם יובא שוב.
      const out = await query(`insert into contacts (phone, name, business, city, tags, notes, status, consent_source, consent_at, source)
        select x.phone, x.name, x.business, x.city, array(select jsonb_array_elements_text(x.tags)), x.notes, $2, $3, $4, $5
        from jsonb_to_recordset($1::jsonb) as x(phone text, name text, business text, city text, tags jsonb, notes text)
        on conflict (phone) do update set
          name=case when contacts.name='' then excluded.name else contacts.name end,
          business=case when contacts.business='' then excluded.business else contacts.business end,
          city=case when contacts.city='' then excluded.city else contacts.city end,
          tags=array(select distinct unnest(contacts.tags || excluded.tags)),
          status=case when contacts.status='pending' then excluded.status else contacts.status end,
          consent_source=case when contacts.status='pending' then excluded.consent_source else contacts.consent_source end,
          consent_at=case when contacts.status='pending' then excluded.consent_at else contacts.consent_at end
        returning id, status, (xmax = 0) as added`,
        [JSON.stringify(rows), p.consent ? 'subscribed' : 'pending', p.consent ? note : '', p.consent ? new Date() : null, str(p.source)]);
      let gid = isUuid(p.groupId) ? p.groupId : '';
      if (str(p.newGroup)) gid = (await query('insert into groups (name) values ($1) on conflict (name) do update set name=excluded.name returning id', [str(p.newGroup, 80)]))[0].id;
      if (gid) await query('insert into group_members select $1, unnest($2::uuid[]) on conflict do nothing', [gid, out.map((r) => r.id)]);
      await query('insert into audit (user_name, action, detail) values ($1,$2,$3)', [me.name, 'ייבא אנשי קשר', `${rows.length} (${str(p.source)})`]);
      const added = out.filter((r) => r.added).length;
      return { added, updated: out.length - added, optedOut: out.filter((r) => r.status === 'opted_out').length, groupId: gid };
    });
  });
}

export async function bulkContacts(ids: string[], op: 'group' | 'ungroup' | 'tag' | 'consent' | 'optout' | 'delete', value = '') {
  return run(async () => {
    const me = await requireEditor();
    ids = uuids(ids);
    need(ids.length, 'לא נבחרו לקוחות');
    if (op === 'group') { need(isUuid(value), 'לא נבחרה קבוצה'); await q('insert into group_members select $1, unnest($2::uuid[]) on conflict do nothing', [value, ids]); }
    if (op === 'ungroup') await q('delete from group_members where group_id=$1 and contact_id=any($2::uuid[])', [value, ids]);
    if (op === 'tag') { need(str(value), 'צריך לכתוב תגית'); await q('update contacts set tags=array(select distinct unnest(tags || $2::text[])) where id=any($1::uuid[])', [ids, tagList(value)]); }
    if (op === 'consent') {
      need(str(value), 'צריך לציין איך התקבל האישור');
      await q("update contacts set status='subscribed', consent_source=$2, consent_at=now(), opted_out_at=null where id=any($1::uuid[]) and status='pending'", [ids, `${str(value)} (סומן על ידי ${me.name})`]);
    }
    if (op === 'optout') await q("update contacts set status='opted_out', opted_out_at=now() where id=any($1::uuid[])", [ids]);
    if (op === 'delete') await q('delete from contacts where id=any($1::uuid[])', [ids]);
    await audit(me, { group: 'הוסיף לקבוצה', ungroup: 'הוציא מקבוצה', tag: 'הוסיף תגית', consent: 'סימן אישור דיוור', optout: 'הסיר מדיוור', delete: 'מחק לקוחות' }[op], `${ids.length} לקוחות`);
  });
}

// ---- קבוצות ----
export async function saveGroup(_: unknown, f: FormData) {
  return run(async () => {
    await requireEditor();
    const id = str(f.get('id')), name = str(f.get('name'), 80);
    need(name, 'צריך לתת שם לקבוצה');
    const dup = await one('select id from groups where name=$1', [name]);
    need(!dup || dup.id === id, 'כבר יש קבוצה בשם הזה');
    if (id) return void (await q('update groups set name=$2, description=$3 where id=$1', [id, name, str(f.get('description'))]));
    const g = await one('insert into groups (name, description) values ($1,$2) returning id', [name, str(f.get('description'))]);
    redirect(`/groups/${g!.id}?add=1`);
  });
}
export async function deleteGroup(id: string) {
  return run(async () => {
    const me = await requireEditor();
    const used = await one("select name from campaigns where status='scheduled' and ($1 = any(include_groups) or $1 = any(exclude_groups))", [id]);
    need(!used, `הקבוצה משמשת בתפוצה המתוזמנת "${used?.name}". בטלו אותה קודם`);
    const [g] = await q('delete from groups where id=$1 returning name', [id]);
    await audit(me, 'מחק קבוצה', g?.name);
    redirect('/groups');
  });
}

// ---- טמפלייטים ----
export async function createTemplate(t: TemplateInput, imageId: string | null) {
  return run(async () => {
    const me = await requireEditor();
    const input: TemplateInput = {
      name: str(t.name, 80), category: t.category === 'UTILITY' ? 'UTILITY' : 'MARKETING', body: String(t.body).replace(/\r/g, '').trim(), footer: str(t.footer, 60),
      buttons: t.buttons.slice(0, 4), variables: tokensIn(t.body).map((key) => ({ key, sample: str(CONTACT_FIELDS[key]?.sample ?? t.variables.find((v) => v.key === key)?.sample) })),
    };
    const bad = validateTemplate(input);
    need(!bad, bad!);
    const img = isUuid(imageId) ? imageId : null;
    const live = isLive();
    const row = (await one(`insert into templates (name, category, body, footer, image_id, buttons, variables, status, is_demo) values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning id`,
      [input.name, input.category, input.body, input.footer, img, JSON.stringify(input.buttons), JSON.stringify(input.variables), live ? 'draft' : 'approved', !live]))!;
    if (live) {
      let sid = '';
      try {
        sid = await tw.createContent(buildContent(input, appUrl(), img && `${img}.jpg`));
        await tw.submitApproval(sid, metaName(row.id), input.category);
        await q("update templates set content_sid=$2, status='pending' where id=$1", [row.id, sid]);
      } catch (e) {
        await q('delete from templates where id=$1', [row.id]);
        if (sid) await tw.deleteContent(sid).catch(() => {});
        throw e;
      }
    }
    await audit(me, 'יצר טמפלייט', input.name);
    redirect('/templates');
  });
}
const STATUS: Record<string, string> = { approved: 'approved', rejected: 'rejected', paused: 'paused', disabled: 'disabled', received: 'pending', pending: 'pending', unsubmitted: 'draft' };
export async function syncTemplates() {
  return run(async () => {
    await requireUser();
    need(isLive(), 'אין חיבור ל-Twilio, אז אין מה לעדכן');
    const rows = await q("select id, content_sid, category from templates where content_sid is not null and not archived order by updated_at limit 100");
    let changed = 0;
    for (const t of rows) {
      const a = await tw.fetchApproval(t.content_sid);
      const category = ['MARKETING', 'UTILITY'].includes(a.category) ? a.category : t.category; // מטא יכולה לשנות קטגוריה
      const r = await q('update templates set status=$2, rejection_reason=$3, category=$4, updated_at=now() where id=$1 and (status<>$2 or category<>$4) returning id', [t.id, STATUS[a.status] ?? 'pending', a.reason, category]);
      changed += r.length;
    }
    return { changed };
  });
}
export async function archiveTemplate(id: string) {
  return run(async () => {
    const me = await requireEditor();
    need(!(await one("select 1 from campaigns where template_id=$1 and status in ('scheduled','sending')", [id])), 'יש תפוצה פעילה או מתוזמנת עם הטמפלייט הזה');
    const [t] = await q('update templates set archived=true where id=$1 returning name, content_sid', [id]);
    if (t?.content_sid && isLive()) await tw.deleteContent(t.content_sid).catch((e) => console.error('deleteContent', e));
    await audit(me, 'מחק טמפלייט', t?.name);
  });
}

// ---- תפוצות ----
export type CampaignInput = { name: string; templateId: string; values: Record<string, string>; imageId: string | null; audience: Audience; scheduledAt: string | null };
const cleanAudience = (a: Audience): Audience => ({ all: !!a.all, include: uuids(a.include), exclude: uuids(a.exclude) });

export async function countAudience(a: Audience) { await requireUser(); return audienceCount(cleanAudience(a)); }

async function usableTemplate(id: string, values: Record<string, string>) {
  const t = isUuid(id) ? await one('select * from templates where id=$1 and not archived', [id]) : null;
  need(t, 'צריך לבחור טמפלייט');
  need(t!.status === 'approved', 'הטמפלייט עדיין לא אושר על ידי מטא');
  need(t!.is_demo === !isLive(), 'הטמפלייט נוצר במצב הדגמה. צרו אותו מחדש כדי לשלוח אותו לאישור מטא');
  const vals: Record<string, string> = {};
  for (const k of tokensIn(t!.body)) if (!CONTACT_FIELDS[k]) { vals[k] = str(values[k], 300); need(vals[k], `צריך למלא את השדה "${k}"`); }
  return { t: t!, vals };
}
export async function createCampaign(p: CampaignInput) {
  return run(async () => {
    const me = await requireEditor();
    const name = str(p.name, 100);
    need(name, 'צריך לתת שם לתפוצה');
    const { t, vals } = await usableTemplate(p.templateId, p.values);
    const a = cleanAudience(p.audience);
    const n = await audienceCount(a);
    need(n.ok > 0, 'אין בקהל שנבחר לקוחות שאישרו דיוור');
    const at = p.scheduledAt ? new Date(p.scheduledAt) : null;
    need(!at || at.getTime() > Date.now(), 'המועד שנבחר כבר עבר');
    need(!at || at.getTime() < Date.now() + 90 * 864e5, 'אפשר לתזמן עד 90 יום קדימה');
    const s = await getSettings();
    const c = (await one(`insert into campaigns (name, template_id, values, image_id, all_contacts, include_groups, exclude_groups, scheduled_at, unit_cost, is_demo, created_by)
      values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning id`, [name, t.id, JSON.stringify(vals), t.image_id && isUuid(p.imageId) ? p.imageId : null, a.all, a.include, a.exclude, at,
      t.category === 'UTILITY' ? s.costUtility : s.costMarketing, !isLive(), me.id]))!;
    try { await launch(c.id); } catch (e) { await q("update campaigns set status='failed', status_note='תהליך השליחה לא הופעל' where id=$1", [c.id]); throw e; }
    await audit(me, at ? 'תזמן תפוצה' : 'שלח תפוצה', `${name} (${n.ok} לקוחות)`);
    redirect(`/campaigns/${c.id}`);
  });
}
export async function sendTest(p: { templateId: string; values: Record<string, string>; imageId: string | null; phone: string }) {
  return run(async () => {
    await requireEditor();
    const phone = normalizePhone(p.phone);
    need(phone, 'מספר הטלפון לא תקין');
    const { t, vals } = await usableTemplate(p.templateId, p.values);
    need(isLive(), 'במצב הדגמה אי אפשר לשלוח הודעת ניסיון אמיתית');
    const img = t.image_id && (isUuid(p.imageId) ? p.imageId : t.image_id);
    const c = await one('select name, business, city from contacts where phone=$1', [phone]);
    await tw.sendTemplate(phone!, t.content_sid, contentVariables(t.body, vals, (c as any) ?? { name: '', business: '', city: '' }, img ? `${img}.jpg` : null));
  });
}
export async function cancelCampaign(id: string) {
  return run(async () => {
    const me = await requireEditor();
    const [c] = await q("update campaigns set status='canceled', finished_at=now(), status_note='' where id=$1 and status in ('scheduled','sending') returning name", [id]);
    need(c, 'התפוצה כבר הסתיימה');
    await q("update recipients set status='skipped', error_message='התפוצה בוטלה' where campaign_id=$1 and status='pending'", [id]);
    await audit(me, 'ביטל תפוצה', c.name);
  });
}
export async function resumeCampaign(id: string) {
  return run(async () => {
    const me = await requireEditor();
    const [c] = await q(`update campaigns set status=case when started_at is null then 'scheduled' else 'sending' end, finished_at=null
      where id=$1 and (status='failed' or (status='sending' and progress_at < now() - interval '10 minutes') or (status='scheduled' and scheduled_at < now() - interval '10 minutes')) returning name`, [id]);
    need(c, 'התפוצה עדיין פעילה, אין צורך להמשיך אותה ידנית');
    await launch(id);
    await audit(me, 'המשיך תפוצה', c.name);
  });
}
export async function retryCampaign(id: string) {
  return run(async () => {
    const me = await requireEditor();
    need(await one("select 1 from campaigns where id=$1 and status='done'", [id]), 'אפשר לנסות שוב רק אחרי שהתפוצה הסתיימה');
    const n = await retryFailed(id);
    need(n, 'אין כישלונות שיש טעם לנסות שוב');
    await audit(me, 'שלח שוב לנכשלים', `${n} לקוחות`);
    return { n };
  });
}

// ---- תיבת הודעות ----
export async function replyTo(contactId: string, text: string) {
  return run(async () => {
    await requireEditor();
    const body = str(text, 1500);
    need(body, 'ההודעה ריקה');
    const c = await one("select id, phone, last_inbound_at > now() - interval '24 hours' as open from contacts where id=$1", [contactId]);
    need(c, 'הלקוח לא נמצא');
    need(c!.open, 'עברו 24 שעות מההודעה האחרונה של הלקוח. אפשר לשלוח לו רק טמפלייט מאושר');
    need(isLive(), 'אין חיבור ל-Twilio, אז ההודעה לא נשלחה');
    const sid = await tw.sendText(c!.phone, body);
    await q("insert into messages (contact_id, direction, body, sid, status) values ($1,'out',$2,$3,'queued') on conflict (sid) do nothing", [contactId, body, sid]);
  });
}
export async function markRead(contactId: string) { await requireUser(); await q('update contacts set unread=0 where id=$1 and unread>0', [contactId]); }

// ---- דוחות ----
export async function shareReport(p: { campaignId?: string; days?: number; validDays: number }) {
  return run(async () => {
    const me = await requireEditor();
    const token = randomBytes(24).toString('base64url');
    const valid = [7, 30, 90].includes(p.validDays) ? p.validDays : 30;
    const days = [7, 30, 90, 365].includes(p.days ?? 0) ? p.days : null;
    need(isUuid(p.campaignId) || days, 'לא נבחר דוח');
    await q('insert into report_links (token, campaign_id, days, expires_at, created_by) values ($1,$2,$3,$4,$5)', [token, p.campaignId ?? null, p.campaignId ? null : days, new Date(Date.now() + valid * 864e5), me.id]);
    await audit(me, 'יצר קישור לדוח');
    return { url: `${appUrl()}/r/${token}` };
  });
}
export async function revokeReport(id: string) { return run(async () => { await requireEditor(); await q('delete from report_links where id=$1', [id]); }); }

// ---- הגדרות ----
export async function updateSettings(_: unknown, f: FormData) {
  return run(async () => {
    const me = await requireAdmin();
    const n = (k: string, min: number, max: number) => { const v = Number(f.get(k)); need(Number.isFinite(v) && v >= min && v <= max, 'יש ערך מספרי לא תקין'); return v; };
    const patch: Partial<Settings> = {
      businessName: str(f.get('businessName'), 60) || 'Via', dailyLimit: Math.round(n('dailyLimit', 1, 1e6)), costMarketing: n('costMarketing', 0, 5), costUtility: n('costUtility', 0, 5),
      optOutReply: str(f.get('optOutReply'), 600), joinReply: str(f.get('joinReply'), 600),
    };
    need(patch.optOutReply && patch.joinReply, 'התשובות האוטומטיות לא יכולות להיות ריקות');
    await saveSettings(patch);
    await audit(me, 'עדכן הגדרות');
  });
}
export async function checkSender(connect: boolean) {
  return run(async () => {
    await (connect ? requireAdmin() : requireUser());
    need(isLive(), 'חסרים פרטי Twilio במשתני הסביבה של Vercel');
    let s = await tw.findSender();
    need(s, 'המספר עדיין לא רשום כשולח וואטסאפ בחשבון Twilio. השלימו את הרישום ב-Twilio Console ונסו שוב');
    if (connect) { await tw.connectWebhook(s.sid); s = (await tw.findSender()) ?? s; }
    const limit = String(s.properties?.messaging_limit ?? '');
    const parsed = tw.parseLimit(limit);
    await saveSettings({
      sender: { sid: s.sid, status: s.status, name: s.profile?.name ?? '', quality: String(s.properties?.quality_rating ?? ''), limit, webhookOk: s.webhook?.callback_url === tw.inboundUrl(), checkedAt: new Date().toISOString() },
      ...(parsed ? { dailyLimit: parsed } : {}),
    });
  });
}
