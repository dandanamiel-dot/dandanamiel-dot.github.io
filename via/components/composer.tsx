'use client';
import Link from 'next/link';
import { useEffect, useMemo, useState, useTransition } from 'react';
import { countAudience, createCampaign, sendTest } from '@/app/actions';
import { timingWarning, usd } from '@/lib/format';
import { CONTACT_FIELDS, renderBody, tokensIn, type Button } from '@/lib/template';
import { Bubble } from './bubble';
import { ImageInput } from './image-input';

type T = { id: string; name: string; category: string; body: string; footer: string; buttons: Button[]; image_id: string | null };
type G = { id: string; name: string; ok: number };
const SAMPLE = { name: 'דנה', business: 'בית הטקסטיל', city: 'חיפה' };
const local = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);

export function Composer({ templates, groups, total, template = '', group = '', live, cost, dailyLimit, copy }: { templates: T[]; groups: G[]; total: number; template?: string; group?: string; live: boolean; cost: { MARKETING: number; UTILITY: number }; dailyLimit: number; copy?: { name: string; values: Record<string, string>; image: string | null; all: boolean; include: string[]; exclude: string[] } }) {
  const [tid, setTid] = useState(templates.some((t) => t.id === template) ? template : templates.length === 1 ? templates[0].id : '');
  const [name, setName] = useState(copy?.name ?? ''), [values, setValues] = useState<Record<string, string>>(copy?.values ?? {}), [image, setImage] = useState<string | null>(copy?.image ?? null);
  const [all, setAll] = useState(copy?.all ?? false), [inc, setInc] = useState<string[]>(copy?.include ?? (group ? [group] : [])), [exc, setExc] = useState<string[]>(copy?.exclude ?? []);
  const [when, setWhen] = useState(''), [later, setLater] = useState(false), [count, setCount] = useState<{ ok: number; pending: number; opted: number } | null>(null);
  const [err, setErr] = useState(''), [sure, setSure] = useState(false), [busy, start] = useTransition(), [phone, setPhone] = useState(''), [test, setTest] = useState('');
  const t = templates.find((x) => x.id === tid);
  const fields = useMemo(() => (t ? tokensIn(t.body).filter((k) => !CONTACT_FIELDS[k]) : []), [t]);
  useEffect(() => {
    let live = true;
    if (!all && !inc.length) { setCount(null); return; }
    const h = setTimeout(() => countAudience({ all, include: inc, exclude: exc }).then((c) => live && setCount(c)).catch(() => {}), 200);
    return () => { live = false; clearTimeout(h); };
  }, [all, inc, exc]);
  const flip = (l: string[], set: (v: string[]) => void, id: string) => set(l.includes(id) ? l.filter((x) => x !== id) : [...l, id]);
  const at = later && when ? new Date(when) : null, warn = at ? timingWarning(at) : later ? null : timingWarning(new Date());
  const missing = !name.trim() ? 'צריך לתת שם לתפוצה' : !t ? 'צריך לבחור טמפלייט' : fields.find((f) => !values[f]?.trim()) ? `צריך למלא את השדה "${fields.find((f) => !values[f]?.trim())}"` : !count?.ok ? 'צריך לבחור קבוצה עם לקוחות שאישרו דיוור' : later && !at ? 'צריך לבחור מועד' : at && at.getTime() < Date.now() ? 'המועד שנבחר כבר עבר' : '';
  const est = count && t ? count.ok * cost[t.category as 'MARKETING'] : 0;
  if (!templates.length) return <div className="panel empty"><b>אין עדיין טמפלייט מאושר</b><p>כדי לשלוח תפוצה צריך קודם נוסח שמטא אישרה.</p><p><Link className="btn primary" href="/templates">לטמפלייטים</Link></p></div>;
  return (
    <div className="cols">
      <div className="stack">
        <section className="panel stack"><h2>ההודעה</h2>
          <div className="grid2"><label className="f">שם התפוצה<input value={name} maxLength={100} onChange={(e) => setName(e.target.value)} placeholder="מלאי מצעים, ינואר" /><small>לשימוש פנימי</small></label>
            <label className="f">טמפלייט<select value={tid} onChange={(e) => { setTid(e.target.value); setImage(null); }}><option value="">בחירה</option>{templates.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label></div>
          {fields.map((f) => <label key={f} className="f">{f}<input value={values[f] ?? ''} maxLength={300} onChange={(e) => setValues({ ...values, [f]: e.target.value })} /></label>)}
          {t?.image_id && <ImageInput label="תמונה לתפוצה הזו" hint="אם לא תבחרו, תישלח התמונה של הטמפלייט." value={image} onChange={setImage} />}
        </section>
        <section className="panel stack"><h2>למי לשלוח</h2>
          <div className="pick">
            <label><input type="checkbox" checked={all} onChange={() => setAll(!all)} /><span>כל הלקוחות</span><span className="small muted num" style={{ flex: 'none' }}>{total}</span></label>
            {!all && groups.map((g) => <label key={g.id}><input type="checkbox" checked={inc.includes(g.id)} onChange={() => flip(inc, setInc, g.id)} /><span>{g.name}</span><span className="small muted num" style={{ flex: 'none' }}>{g.ok}</span></label>)}</div>
          {!groups.length && <p className="muted">עוד לא יצרתם קבוצות. <Link href="/groups">יצירת קבוצה</Link></p>}
          {groups.length > 0 && <details open={exc.length > 0}><summary>לא לשלוח למי שנמצא בקבוצה…</summary><div className="pick" style={{ marginTop: 10 }}>{groups.filter((g) => all || !inc.includes(g.id)).map((g) => <label key={g.id}><input type="checkbox" checked={exc.includes(g.id)} onChange={() => flip(exc, setExc, g.id)} /><span>{g.name}</span></label>)}</div></details>}
        </section>
        <section className="panel stack"><h2>מתי</h2>
          <div className="pick"><label><input type="radio" name="w" checked={!later} onChange={() => setLater(false)} /><span>עכשיו</span></label><label><input type="radio" name="w" checked={later} onChange={() => { setLater(true); if (!when) { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(10, 0, 0, 0); setWhen(local(d)); } }} /><span>במועד אחר</span></label></div>
          {later && <label className="f">תאריך ושעה<input type="datetime-local" value={when} min={local(new Date())} onChange={(e) => setWhen(e.target.value)} /></label>}
          {warn && <p className="warn">{warn}.</p>}
        </section>
      </div>
      <aside className="stack" style={{ position: 'sticky', top: 20 }}>
        {t ? <Bubble body={renderBody(t.body, values, SAMPLE)} footer={t.footer} buttons={t.buttons} image={(image || t.image_id) && `/m/${image || t.image_id}.jpg`} /> : <Bubble body="" buttons={[]} />}
        <section className="panel stack">
          <div><div className="row between"><span>נמענים</span><b className="num">{count ? count.ok.toLocaleString('he-IL') : '–'}</b></div>
            <div className="row between"><span>עלות משוערת</span><b className="num">{count ? usd(est) : '–'}</b></div>
            {count && count.pending + count.opted > 0 && <p className="small muted" style={{ marginTop: 6 }}>{count.pending > 0 && `${count.pending} בלי אישור דיוור`}{count.pending > 0 && count.opted > 0 && ' ו-'}{count.opted > 0 && `${count.opted} שביקשו הסרה`} לא יקבלו.</p>}</div>
          {live && count && count.ok > dailyLimit && <p className="warn small">המכסה שלכם היא {dailyLimit.toLocaleString('he-IL')} לקוחות ב-24 שעות. השליחה תתפרס לבד על פני כמה ימים.</p>}
          {err && <p className="err" role="alert">{err}</p>}
          {!sure ? <button className="btn primary" onClick={() => { setErr(missing); if (!missing) setSure(true); }}>{later ? 'תזמון התפוצה' : 'שליחת התפוצה'}</button>
            : <div className="stack" style={{ gap: 10 }}><p><b>{later ? 'לתזמן' : 'לשלוח עכשיו'} ל-{count?.ok.toLocaleString('he-IL')} לקוחות?</b>{!later && ' אי אפשר לבטל הודעה שכבר יצאה.'}</p><div className="row"><button className="btn primary" disabled={busy} onClick={() => start(async () => { const r = await createCampaign({ name, templateId: tid, values, imageId: image, audience: { all, include: all ? [] : inc, exclude: exc }, scheduledAt: at ? at.toISOString() : null }); if (r && 'error' in r) { setErr(r.error); setSure(false); } })}>{busy ? 'רגע…' : later ? 'כן, לתזמן' : 'כן, לשלוח'}</button><button className="btn" onClick={() => setSure(false)}>חזרה</button></div></div>}
          {live && t && <details><summary>הודעת ניסיון לטלפון שלי</summary><div className="row" style={{ marginTop: 10 }}><input type="tel" dir="ltr" aria-label="מספר לניסיון" placeholder="050-1234567" value={phone} onChange={(e) => setPhone(e.target.value)} style={{ flex: 1, width: 0, minWidth: 140 }} /><button className="btn sm" disabled={busy || !phone} onClick={() => start(async () => { const r = await sendTest({ templateId: tid, values, imageId: image, phone }); setTest('error' in r ? r.error : 'נשלחה. היא אמורה להגיע תוך כמה שניות'); })}>שליחה</button></div>{test && <p className="small" role="status" style={{ marginTop: 8 }}>{test}</p>}</details>}
        </section>
      </aside>
    </div>
  );
}
