'use client';
import Link from 'next/link';
import { useEffect, useMemo, useState, useTransition } from 'react';
import { FileButton } from './file-button';
import { importContacts } from '@/app/actions';
import { parseCsv, parsePasted, parsePicker, parseTable, parseVcf, type ParseResult } from '@/lib/import';
import { displayPhone } from '@/lib/phone';

type Tab = 'phone' | 'file' | 'paste';
async function readFiles(files: FileList | File[]): Promise<ParseResult> {
  const all: ParseResult = { ok: [], bad: [], dupes: 0 }, seen = new Set<string>();
  for (const f of files) {
    let r: ParseResult;
    if (/\.xlsx$/i.test(f.name)) r = parseTable((await (await import('read-excel-file/browser')).readSheet(f)) as unknown[][]);
    else if (/\.xls$/i.test(f.name)) throw new Error('קובץ xls ישן לא נתמך. שמרו אותו באקסל בפורמט xlsx ונסו שוב');
    else {
      const buf = await f.arrayBuffer();
      let text = new TextDecoder('utf-8').decode(buf);
      if (text.includes('\ufffd')) text = new TextDecoder('windows-1255').decode(buf); // CSV מאקסל בעברית
      r = /BEGIN:VCARD/i.test(text) ? parseVcf(text) : parseTable(parseCsv(text));
    }
    for (const c of r.ok) { if (seen.has(c.phone)) all.dupes++; else { seen.add(c.phone); all.ok.push(c); } }
    all.bad.push(...r.bad); all.dupes += r.dupes;
  }
  return all;
}

export function Importer({ groups }: { groups: { id: string; name: string }[] }) {
  const [tab, setTab] = useState<Tab>('phone'), [picker, setPicker] = useState(false), [paste, setPaste] = useState('');
  const [data, setData] = useState<ParseResult | null>(null), [source, setSource] = useState(''), [sel, setSel] = useState<Set<string>>(new Set()), [find, setFind] = useState('');
  const [consent, setConsent] = useState(''), [note, setNote] = useState(''), [group, setGroup] = useState(''), [newGroup, setNewGroup] = useState(''), [tag, setTag] = useState('');
  const [err, setErr] = useState(''), [done, setDone] = useState<null | { added: number; updated: number; optedOut: number; groupId: string }>(null), [busy, start] = useTransition();
  useEffect(() => setPicker('contacts' in navigator && 'ContactsManager' in window), []);

  const load = (r: ParseResult, src: string) => {
    setErr('');
    if (!r.ok.length) return setErr(r.bad.length ? 'לא נמצא אף מספר טלפון תקין' : 'לא נמצאו אנשי קשר');
    setData(r); setSource(src); setSel(new Set(r.ok.map((c) => c.phone)));
  };
  const files = async (f: FileList | null) => { if (f?.length) try { load(await readFiles(f), 'ייבוא מקובץ'); } catch (e) { setErr(e instanceof Error && /[א-ת]/.test(e.message) ? e.message : 'לא הצלחנו לקרוא את הקובץ'); } };
  const pick = async () => { try { load(parsePicker(await (navigator as any).contacts.select(['name', 'tel'], { multiple: true })), 'ייבוא מהנייד'); } catch { setErr('הבחירה בוטלה'); } };
  const shown = useMemo(() => data?.ok.filter((c) => !find || `${c.name} ${c.business} ${c.phone}`.toLowerCase().includes(find.toLowerCase())) ?? [], [data, find]);

  if (done) return (
    <div className="panel stack"><h2>הייבוא הסתיים</h2>
      <p>{done.added} לקוחות נוספו{done.updated > 0 && `, ${done.updated} כבר היו ברשימה והפרטים שלהם הושלמו`}.</p>
      {done.optedOut > 0 && <p className="warn">{done.optedOut} מהם ביקשו בעבר הסרה, ולכן נשארו מוסרים מהדיוור.</p>}
      <div className="row"><Link className="btn primary" href={done.groupId ? `/groups/${done.groupId}` : '/contacts'}>{done.groupId ? 'לקבוצה' : 'לרשימת הלקוחות'}</Link><button className="btn" onClick={() => { setDone(null); setData(null); setPaste(''); }}>ייבוא נוסף</button></div></div>
  );
  if (!data) return (
    <div className="panel stack">
      <div className="tabs" role="tablist">{([['phone', 'מהטלפון'], ['file', 'מקובץ'], ['paste', 'הדבקה']] as [Tab, string][]).map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => { setTab(k); setErr(''); }}>{l}</button>)}</div>
      {tab === 'phone' && <>
        {picker ? <div className="stack" style={{ gap: 10 }}><p>ייפתח חלון אנשי הקשר של הטלפון. סמנו את מי שרוצים וחזרו לכאן.</p><div><button className="btn primary" onClick={pick}>בחירה מאנשי הקשר</button></div></div>
          : <p>הדפדפן הזה לא מאפשר לפתוח ישירות את אנשי הקשר. באנדרואיד זה עובד ב-Chrome. באייפון מעבירים קובץ, וזה לוקח דקה:</p>}
        <details open={!picker}><summary>אייפון: ייצוא אנשי קשר לקובץ</summary><ol style={{ marginTop: 8 }}>
          <li>פותחים את אפליקציית אנשי קשר ולוחצים למעלה על ״רשימות״.</li><li>לוחצים לחיצה ארוכה על הרשימה הרצויה, או על ״כל אנשי הקשר״, ובוחרים ״ייצוא״.</li><li>בוחרים ״שמירה בקבצים״.</li><li>חוזרים לכאן ובוחרים את הקובץ. במסך הבא אפשר לסמן רק את מי שצריך.</li></ol></details>
        <details><summary>אנדרואיד: ייצוא לקובץ</summary><p style={{ marginTop: 8 }}>באפליקציית אנשי הקשר נכנסים ל״תיקון וניהול״ או ל״הגדרות״, בוחרים ״ייצוא לקובץ״, ואז בוחרים את הקובץ כאן.</p></details>
        <FileButton text="בחירת קובץ אנשי קשר (vcf)" accept=".vcf,text/vcard,text/x-vcard" multiple onPick={files} />
      </>}
      {tab === 'file' && <><p>אקסל (xlsx) או CSV. עמודות מזוהות לפי הכותרת: שם, טלפון, עסק, עיר, תגיות, הערות. חובה רק טלפון.</p><FileButton text="בחירת קובץ" accept=".xlsx,.csv,.txt,.vcf" onPick={files} /></>}
      {tab === 'paste' && <><label className="f">שורה לכל לקוח, שם ומספר<textarea value={paste} onChange={(e) => setPaste(e.target.value)} placeholder={'דנה כהן 050-1234567\nבית הטקסטיל, 052-7654321'} style={{ minHeight: 160 }} /></label><div><button className="btn primary" disabled={!paste.trim()} onClick={() => load(parsePasted(paste), 'הדבקה')}>המשך</button></div></>}
      {err && <p className="err" role="alert">{err}</p>}
    </div>
  );
  const all = shown.length > 0 && shown.every((c) => sel.has(c.phone));
  return (
    <div className="cols">
      <div className="panel flush">
        <div className="toolbar"><input type="search" aria-label="חיפוש" placeholder="חיפוש ברשימה" value={find} onChange={(e) => setFind(e.target.value)} /></div>
        <label className="check" style={{ padding: '10px 14px', borderBottom: '1px solid var(--line)' }}><input type="checkbox" checked={all} onChange={() => setSel((s) => { const n = new Set(s); shown.forEach((c) => (all ? n.delete(c.phone) : n.add(c.phone))); return n; })} />{find ? 'בחירת כל המוצגים' : 'בחירת כולם'} ({shown.length})</label>
        <div className="scroll"><table><tbody>{shown.slice(0, 500).map((c) => <tr key={c.phone}><td style={{ width: 40 }}><input type="checkbox" aria-label={c.name || c.phone} checked={sel.has(c.phone)} onChange={() => setSel((s) => { const n = new Set(s); n.has(c.phone) ? n.delete(c.phone) : n.add(c.phone); return n; })} /></td><td>{c.name || <span className="muted">ללא שם</span>}{c.business && <div className="small muted">{c.business}</div>}</td><td><span className="ltr num">{displayPhone(c.phone)}</span></td></tr>)}</tbody></table>
          {shown.length > 500 && <p className="empty">מוצגים 500 הראשונים. השתמשו בחיפוש כדי למצוא אחרים.</p>}</div>
        {(data.bad.length > 0 || data.dupes > 0) && <details style={{ padding: 14, borderTop: '1px solid var(--line)' }}><summary>{data.bad.length > 0 && `${data.bad.length} דולגו כי המספר לא תקין`}{data.bad.length > 0 && data.dupes > 0 && ', '}{data.dupes > 0 && `${data.dupes} כפולים אוחדו`}</summary><ul className="small" style={{ marginTop: 8 }}>{data.bad.slice(0, 50).map((b, i) => <li key={i}>{b.name || 'ללא שם'} <span className="ltr">{b.phone}</span></li>)}</ul></details>}
      </div>
      <aside className="panel stack">
        <h2>{sel.size} לקוחות לייבוא</h2>
        <fieldset style={{ border: 0, padding: 0 }}><legend className="f" style={{ marginBottom: 8 }}>האם הם אישרו לקבל הודעות שיווק מ-Via?</legend>
          <div className="pick">
            <label><input type="radio" name="c" checked={consent === 'yes'} onChange={() => setConsent('yes')} /><span>כן, כולם אישרו</span></label>
            <label><input type="radio" name="c" checked={consent === 'no'} onChange={() => setConsent('no')} /><span>לא, או לא בטוח</span></label></div></fieldset>
        {consent === 'yes' && <label className="f">איך התקבל האישור?<input value={note} onChange={(e) => setNote(e.target.value)} placeholder="טופס פתיחת לקוח" /><small>נשמר כתיעוד בכרטיס הלקוח</small></label>}
        {consent === 'no' && <p className="small muted">הם יישמרו ברשימה אבל לא יקבלו תפוצות עד שיתועד אישור. דיוור פרסומי בלי הסכמה אסור לפי חוק הספאם.</p>}
        <label className="f">הוספה לקבוצה<select value={group} onChange={(e) => setGroup(e.target.value)}><option value="">בלי קבוצה</option>{groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}<option value="new">קבוצה חדשה…</option></select></label>
        {group === 'new' && <label className="f">שם הקבוצה החדשה<input value={newGroup} onChange={(e) => setNewGroup(e.target.value)} /></label>}
        <label className="f">תגית לכולם<input value={tag} onChange={(e) => setTag(e.target.value)} placeholder="לא חובה" /></label>
        {err && <p className="err" role="alert">{err}</p>}
        <div className="row"><button className="btn primary" disabled={busy || !sel.size || !consent || (consent === 'yes' && !note.trim()) || (group === 'new' && !newGroup.trim())} onClick={() => start(async () => {
          const r = await importContacts({ rows: data.ok.filter((c) => sel.has(c.phone)), source, consent: consent === 'yes', consentNote: note, groupId: group === 'new' ? '' : group, newGroup: group === 'new' ? newGroup : '', tag });
          if ('error' in r) setErr(r.error); else setDone(r as any);
        })}>{busy ? 'מייבא…' : 'ייבוא'}</button><button className="btn" onClick={() => setData(null)}>חזרה</button></div>
      </aside>
    </div>
  );
}
