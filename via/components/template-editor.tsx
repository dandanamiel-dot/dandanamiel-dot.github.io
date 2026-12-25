'use client';
import { useRef, useState, useTransition } from 'react';
import { createTemplate } from '@/app/actions';
import { CONTACT_FIELDS, OPT_OUT_BUTTON, OPT_OUT_ID, STARTERS, tokensIn, validateTemplate, type Button, type TemplateInput } from '@/lib/template';
import { Bubble } from './bubble';
import { ImageInput } from './image-input';

const EMPTY: TemplateInput = { name: '', category: 'MARKETING', body: '', footer: '', buttons: [OPT_OUT_BUTTON], variables: [] };
export function TemplateEditor({ live }: { live: boolean }) {
  const [t, setT] = useState<TemplateInput | null>(null), [image, setImage] = useState<string | null>(null), [custom, setCustom] = useState('');
  const [err, setErr] = useState(''), [busy, start] = useTransition(), ref = useRef<HTMLTextAreaElement>(null);
  if (!t) return (
    <div className="panel stack"><h2>במה להתחיל?</h2><div className="half" style={{ gap: 10 }}>
      {STARTERS.map((s) => <button key={s.title} className="btn" style={{ display: 'block', textAlign: 'start', whiteSpace: 'normal', padding: '12px 16px', height: '100%' }} onClick={() => setT(structuredClone(s.t))}>
        <b>{s.title}</b> <span className="small muted">{s.hint}</span><br /><span className="small muted" style={{ fontWeight: 400 }}>{s.t.body.split('\n')[1]}</span></button>)}
      <button className="btn" style={{ padding: '12px 16px', height: '100%' }} onClick={() => setT(structuredClone(EMPTY))}>התחלה מדף ריק</button></div></div>
  );
  const set = (p: Partial<TemplateInput>) => setT({ ...t, ...p });
  const insert = (key: string) => {
    const el = ref.current!, a = el.selectionStart, b = el.selectionEnd, tok = `{{${key}}}`;
    set({ body: t.body.slice(0, a) + tok + t.body.slice(b) });
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(a + tok.length, a + tok.length); });
  };
  const keys = tokensIn(t.body), mine = keys.filter((k) => !CONTACT_FIELDS[k]);
  const full: TemplateInput = { ...t, variables: keys.map((key) => ({ key, sample: CONTACT_FIELDS[key]?.sample ?? t.variables.find((v) => v.key === key)?.sample ?? '' })) };
  const btn = (i: number, p: object) => set({ buttons: t.buttons.map((b, j) => (j === i ? { ...b, ...p } as Button : b)) });
  const optOut = t.buttons.some((b) => b.type === 'QUICK_REPLY' && b.id === OPT_OUT_ID);
  return (
    <div className="cols">
      <div className="panel stack">
        <div className="grid2">
          <label className="f">שם הטמפלייט<input value={t.name} onChange={(e) => set({ name: e.target.value })} maxLength={80} /><small>לשימוש פנימי, הלקוח לא רואה</small></label>
          <label className="f">סוג<select value={t.category} onChange={(e) => set({ category: e.target.value as any })}><option value="MARKETING">שיווקי: מלאי, מבצעים, עדכונים</option><option value="UTILITY">שירות: עדכון על הזמנה קיימת</option></select><small>{t.category === 'UTILITY' ? 'רק לעדכון על עסקה שכבר קיימת. תוכן שיווקי יסווג מחדש או יידחה' : 'מתאים לכל הודעת תפוצה כללית'}</small></label>
        </div>
        <label className="f">תוכן ההודעה<textarea ref={ref} value={t.body} onChange={(e) => set({ body: e.target.value })} style={{ minHeight: 170 }} maxLength={1100} /><small className="num">{t.body.length} מתוך 1,024 תווים</small></label>
        <div className="f"><span>הוספת שדה משתנה</span><div className="row">
          {Object.keys(CONTACT_FIELDS).map((k) => <button key={k} type="button" className="btn sm" onClick={() => insert(k)}>{k}</button>)}
          <input style={{ width: 170, minHeight: 36 }} placeholder="שדה אחר, למשל מוצר" aria-label="שם שדה חדש" value={custom} onChange={(e) => setCustom(e.target.value.replace(/[{}]/g, ''))} />
          <button type="button" className="btn sm" disabled={!custom.trim()} onClick={() => { insert(custom.trim()); setCustom(''); }}>הוספה</button></div>
          <small>שם, עסק ועיר מתמלאים לבד מכרטיס הלקוח. שדות אחרים ממלאים בכל תפוצה מחדש.</small></div>
        {mine.length > 0 && <div className="stack" style={{ gap: 10 }}><h3>דוגמאות עבור מטא</h3>{mine.map((k) => <label className="f" key={k}>{k}<input value={full.variables.find((v) => v.key === k)?.sample ?? ''} onChange={(e) => set({ variables: [...t.variables.filter((v) => v.key !== k), { key: k, sample: e.target.value }] })} placeholder="ערך לדוגמה" /></label>)}</div>}
        <ImageInput label="תמונה בראש ההודעה" hint="לא חובה. אפשר יהיה להחליף אותה בכל תפוצה, בלי אישור נוסף." value={image} onChange={setImage} />
        <label className="f">שורה תחתונה<input value={t.footer} maxLength={60} onChange={(e) => set({ footer: e.target.value })} placeholder="לא חובה" /></label>
        <div className="stack" style={{ gap: 10 }}><h3>כפתורים</h3>
          {t.buttons.map((b, i) => (b.type === 'QUICK_REPLY' && b.id === OPT_OUT_ID ? null : <div key={i} className="row"><input style={{ flex: '1 1 130px', width: 0 }} maxLength={20} placeholder="טקסט הכפתור" aria-label="טקסט הכפתור" value={b.title} onChange={(e) => btn(i, { title: e.target.value })} />{b.type === 'URL' && <input style={{ flex: '2 1 200px', width: 0 }} dir="ltr" placeholder="https://" aria-label="קישור" value={b.url} onChange={(e) => btn(i, { url: e.target.value })} />}<button type="button" className="link danger" onClick={() => set({ buttons: t.buttons.filter((_, j) => j !== i) })}>הסרה</button></div>))}
          <div className="row">{t.buttons.filter((b) => b.type === 'URL').length < 2 && t.buttons.length < 4 && <button type="button" className="btn sm" onClick={() => set({ buttons: [{ type: 'URL', title: '', url: 'https://' }, ...t.buttons] })}>כפתור קישור</button>}
            {t.buttons.length < 4 && <button type="button" className="btn sm" onClick={() => set({ buttons: [...t.buttons.filter((b) => !(b.type === 'QUICK_REPLY' && b.id === OPT_OUT_ID)), { type: 'QUICK_REPLY', title: '', id: `R${Date.now()}` }, ...(optOut ? [OPT_OUT_BUTTON] : [])] })}>כפתור תשובה מהירה</button>}</div>
          <label className="check"><input type="checkbox" checked={optOut} onChange={() => set({ buttons: optOut ? t.buttons.filter((b) => !(b.type === 'QUICK_REPLY' && b.id === OPT_OUT_ID)) : [...t.buttons, OPT_OUT_BUTTON] })} /><span>כפתור הסרה מהרשימה{t.category === 'MARKETING' && !optOut && <><br /><span className="small" style={{ color: 'var(--bad)' }}>החוק מחייב אפשרות הסרה בכל הודעת שיווק. בלי הכפתור, כתבו בהודעה איך להסיר.</span></>}</span></label></div>
        {err && <p className="err" role="alert">{err}</p>}
        <div className="row"><button className="btn primary" disabled={busy} onClick={() => { const bad = validateTemplate(full); if (bad) return setErr(bad); start(async () => { const r = await createTemplate(full, image); if (r && 'error' in r) setErr(r.error); }); }}>{busy ? 'שולח…' : live ? 'שליחה לאישור מטא' : 'שמירה (הדגמה)'}</button><button className="btn" onClick={() => { setT(null); setErr(''); }}>בחירת נוסח אחר</button></div>
      </div>
      <aside className="stack" style={{ position: 'sticky', top: 20 }}><Bubble body={t.body} footer={t.footer} buttons={t.buttons} image={image && `/m/${image}.jpg`} highlight /></aside>
    </div>
  );
}
