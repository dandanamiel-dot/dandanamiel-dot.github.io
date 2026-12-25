import type { Metadata } from 'next';
import { addUser, changePassword, checkSender, removeUser, updateSettings } from '@/app/actions';
import { Act, CopyShare, Form, Tag } from '@/components/ui';
import { requireUser, ROLE_LABEL } from '@/lib/auth';
import { q } from '@/lib/db';
import { dateTime, num } from '@/lib/format';
import { displayPhone } from '@/lib/phone';
import { appUrl, getSettings, isLive, senderNumber } from '@/lib/settings';
export const metadata: Metadata = { title: 'הגדרות' };
const Q: Record<string, [string, string]> = { GREEN: ['טובה', 'good'], HIGH: ['טובה', 'good'], YELLOW: ['בינונית', 'wait'], MEDIUM: ['בינונית', 'wait'], RED: ['נמוכה', 'bad'], LOW: ['נמוכה', 'bad'] };
export default async function SettingsPage() {
  const u = await requireUser(), admin = u.role === 'admin', live = isLive();
  const [s, users, log] = await Promise.all([getSettings(), admin ? q('select id, name, email, role from users order by created_at') : [], admin ? q('select * from audit order by id desc limit 30') : []]);
  const envs: [string, boolean][] = [['TWILIO_ACCOUNT_SID', !!process.env.TWILIO_ACCOUNT_SID], ['TWILIO_AUTH_TOKEN', !!process.env.TWILIO_AUTH_TOKEN], ['TWILIO_WHATSAPP_NUMBER', !!senderNumber()]];
  const n = s.sender, online = n?.status.startsWith('ONLINE');
  return (<>
    <div className="head"><h1>הגדרות</h1></div>
    <div className="half">
      <section className="panel stack"><h2>מספר הוואטסאפ</h2>
        {!live ? <><p>המערכת במצב הדגמה. כדי לשלוח באמת, מוסיפים את הערכים האלה ב-Vercel, תחת Settings ואז Environment Variables, ומריצים Redeploy:</p>
          <ul>{envs.map(([k, ok]) => <li key={k}><code className="ltr">{k}</code> <Tag v={ok ? ['מוגדר', 'good'] : ['חסר', 'wait']} /></li>)}</ul></>
          : <><div className="stack" style={{ gap: 8 }}>
            <div className="row between"><span>המספר</span><b className="ltr num">{displayPhone(senderNumber())}</b></div>
            {n ? <><div className="row between"><span>מצב</span><Tag v={online ? ['פעיל', 'good'] : [n.status, 'bad']} /></div>
              <div className="row between"><span>שם התצוגה</span><b>{n.name || '–'}</b></div>
              <div className="row between"><span>דירוג איכות של מטא</span>{Q[n.quality.toUpperCase()] ? <Tag v={Q[n.quality.toUpperCase()]} /> : <span>עוד אין</span>}</div>
              <div className="row between"><span>מכסה ל-24 שעות</span><b className="num">{num(s.dailyLimit)} לקוחות</b></div>
              <div className="row between"><span>קבלת תשובות ועדכוני מסירה</span><Tag v={n.webhookOk ? ['מחובר', 'good'] : ['לא מחובר', 'bad']} /></div>
              <p className="small muted">נבדק ב-{dateTime(n.checkedAt)}</p></> : <p className="muted">הפרטים הוגדרו. לחצו כדי לחבר את המספר לאפליקציה.</p>}</div>
            <div className="row">{admin && !n?.webhookOk && <Act className="btn primary" run={checkSender.bind(null, true)}>חיבור המספר לאפליקציה</Act>}<Act run={checkSender.bind(null, false)}>בדיקת מצב</Act></div></>}
      </section>
      <section className="panel stack"><h2>עמוד הצטרפות ללקוחות</h2><p>עמוד עם ברקוד וכפתור. הלקוח שולח הודעה מהטלפון שלו ונרשם כמאשר דיוור. מתאים לחתימת מייל, לחשבוניות ולאולם התצוגה.</p><CopyShare url={`${appUrl()}/join`} title="הצטרפות לעדכוני Via בוואטסאפ" /></section>
      {admin && <section className="panel stack"><h2>כללי</h2>
        <Form action={updateSettings} submit="שמירה" done="ההגדרות נשמרו">
          <label className="f">שם העסק<input name="businessName" defaultValue={s.businessName} /></label>
          <label className="f">מכסת לקוחות ל-24 שעות<input name="dailyLimit" type="number" min={1} defaultValue={s.dailyLimit} dir="ltr" /><small>מתעדכנת לבד בבדיקת מצב המספר. ברירת המחדל לחשבון חדש שלא אומת: 250</small></label>
          <div className="grid2"><label className="f">עלות להודעה שיווקית ($)<input name="costMarketing" type="number" step="0.0001" min={0} defaultValue={s.costMarketing} dir="ltr" /></label><label className="f">עלות להודעת שירות ($)<input name="costUtility" type="number" step="0.0001" min={0} defaultValue={s.costUtility} dir="ltr" /></label></div>
          <p className="small muted">משמש להערכה בלבד. החיוב בפועל מופיע ב-Twilio.</p>
          <label className="f">תשובה אוטומטית למי שביקש הסרה<textarea name="optOutReply" defaultValue={s.optOutReply} style={{ minHeight: 84 }} /></label>
          <label className="f">תשובה אוטומטית למי שהצטרף<textarea name="joinReply" defaultValue={s.joinReply} style={{ minHeight: 84 }} /></label>
        </Form></section>}
      <div className="stack">
        {admin && <section className="panel stack"><h2>משתמשים</h2>
          <div className="stack" style={{ gap: 8 }}>{users.map((x) => <div key={x.id} className="row between"><span>{x.name} <span className="small muted">{ROLE_LABEL[x.role as 'admin']}, <span className="ltr">{x.email}</span></span></span>{x.id !== u.id && <Act className="link danger" run={removeUser.bind(null, x.id)} confirm={`למחוק את ${x.name}?`}>מחיקה</Act>}</div>)}</div>
          <details><summary>הוספת משתמש</summary><div style={{ marginTop: 14 }}><Form action={addUser} submit="הוספה" done="המשתמש נוסף. מסרו לו את האימייל והסיסמה" reset>
            <div className="grid2"><label className="f">שם<input name="name" required autoComplete="off" /></label><label className="f">אימייל<input name="email" type="email" required dir="ltr" autoComplete="off" /></label><label className="f">סיסמה זמנית<input name="password" required minLength={10} dir="ltr" autoComplete="off" /></label><label className="f">הרשאה<select name="role" defaultValue="editor"><option value="editor">עורך: שולח ומנהל לקוחות</option><option value="viewer">צפייה בלבד</option><option value="admin">מנהל: כולל הגדרות ומשתמשים</option></select></label></div></Form></div></details></section>}
        <section className="panel"><details><summary>החלפת הסיסמה שלי</summary><div style={{ marginTop: 14 }}><Form action={changePassword} submit="החלפה" done="הסיסמה הוחלפה" reset><label className="f">סיסמה נוכחית<input name="current" type="password" required dir="ltr" autoComplete="current-password" /></label><label className="f">סיסמה חדשה<input name="next" type="password" required minLength={10} dir="ltr" autoComplete="new-password" /></label></Form></div></details></section>
        {log.length > 0 && <section className="panel"><details><summary>יומן פעולות</summary><ul className="small" style={{ marginTop: 10 }}>{log.map((l) => <li key={l.id}>{l.user_name} {l.action}{l.detail && `: ${l.detail}`} <span className="muted num">{dateTime(l.at)}</span></li>)}</ul></details></section>}
      </div>
    </div></>);
}
