'use client';
import Link from 'next/link';
import { useMemo, useState, useTransition } from 'react';
import { bulkContacts, type Result } from '@/app/actions';
import { CONTACT_STATUS } from '@/lib/labels';
import { Tag } from './ui';

export type Person = { id: string; phone: string; shown: string; name: string; business: string; city: string; tags: string[]; status: string };
type Op = Parameters<typeof bulkContacts>[1];
const LABEL: Record<Op, string> = { group: 'הוספה לקבוצה', ungroup: 'הוצאה מהקבוצה', tag: 'הוספת תגית', consent: 'סימון אישור דיוור', optout: 'הסרה מדיוור', delete: 'מחיקה' };

/** טבלת לקוחות עם חיפוש, סינון ובחירה מרובה. משמשת גם לניהול לקוחות וגם לבניית קבוצות. */
export function People({ people, groups = [], mode, groupId, status = '', canEdit }: { people: Person[]; groups?: { id: string; name: string }[]; mode: 'manage' | 'add' | 'members'; groupId?: string; status?: string; canEdit: boolean }) {
  const [text, setText] = useState(''), [tag, setTag] = useState(''), [city, setCity] = useState(''), [st, setSt] = useState(status);
  const [sel, setSel] = useState<Set<string>>(new Set()), [op, setOp] = useState<Op>('group'), [val, setVal] = useState(''), [limit, setLimit] = useState(100);
  const [msg, setMsg] = useState<Result | null>(null), [busy, start] = useTransition();
  const tags = useMemo(() => [...new Set(people.flatMap((p) => p.tags))].sort(), [people]);
  const cities = useMemo(() => [...new Set(people.map((p) => p.city).filter(Boolean))].sort(), [people]);
  const list = useMemo(() => {
    const t = text.trim().toLowerCase(), digits = t.replace(/\D/g, '').replace(/^0/, '');
    return people.filter((p) => (!st || p.status === st) && (!tag || p.tags.includes(tag)) && (!city || p.city === city)
      && (!t || `${p.name} ${p.business} ${p.city}`.toLowerCase().includes(t) || (digits.length > 2 && p.phone.includes(digits))));
  }, [people, text, tag, city, st]);
  const all = list.length > 0 && list.every((p) => sel.has(p.id));
  const toggle = (id: string) => setSel((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const run = (o: Op, v: string) => {
    if (o === 'delete' && !confirm(`למחוק ${sel.size} לקוחות? היסטוריית ההודעות שלהם תימחק, וגם הסימון של מי שביקש הסרה.`)) return;
    if (o === 'optout' && !confirm(`להסיר ${sel.size} לקוחות מרשימת הדיוור?`)) return;
    start(async () => { const r = await bulkContacts([...sel], o, v); setMsg(r); if (r.ok) { setSel(new Set()); setVal(''); } });
  };
  return (
    <div className="panel flush">
      <div className="filters">
        <input type="search" placeholder="חיפוש לפי שם, עסק או טלפון" aria-label="חיפוש" value={text} onChange={(e) => setText(e.target.value)} />
        <select aria-label="מצב" value={st} onChange={(e) => setSt(e.target.value)}><option value="">כל המצבים</option>{Object.entries(CONTACT_STATUS).map(([k, v]) => <option key={k} value={k}>{v[0]}</option>)}</select>
        {tags.length > 0 && <select aria-label="תגית" value={tag} onChange={(e) => setTag(e.target.value)}><option value="">כל התגיות</option>{tags.map((t) => <option key={t}>{t}</option>)}</select>}
        {cities.length > 0 && <select aria-label="עיר" value={city} onChange={(e) => setCity(e.target.value)}><option value="">כל הערים</option>{cities.map((t) => <option key={t}>{t}</option>)}</select>}
      </div>
      {canEdit && sel.size > 0 && <div className="selbar">
        <b>{sel.size} נבחרו</b>
        {mode === 'add' && <button className="btn primary sm" disabled={busy} onClick={() => run('group', groupId!)}>הוספה לקבוצה</button>}
        {mode === 'members' && <button className="btn sm" disabled={busy} onClick={() => run('ungroup', groupId!)}>הוצאה מהקבוצה</button>}
        {mode === 'manage' && <>
          <select aria-label="פעולה" value={op} onChange={(e) => { setOp(e.target.value as Op); setVal(''); }}>{(['group', 'tag', 'consent', 'optout', 'delete'] as Op[]).map((o) => <option key={o} value={o}>{LABEL[o]}</option>)}</select>
          {op === 'group' && <select aria-label="קבוצה" value={val} onChange={(e) => setVal(e.target.value)}><option value="">בחירת קבוצה</option>{groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select>}
          {op === 'tag' && <input aria-label="תגית" placeholder="שם התגית" value={val} onChange={(e) => setVal(e.target.value)} />}
          {op === 'consent' && <input aria-label="איך התקבל האישור" placeholder="איך התקבל האישור?" value={val} onChange={(e) => setVal(e.target.value)} />}
          <button className="btn primary sm" disabled={busy || (['group', 'tag', 'consent'].includes(op) && !val.trim())} onClick={() => run(op, val)}>ביצוע</button>
        </>}
        <button className="link" onClick={() => setSel(new Set())}>ביטול הבחירה</button>
      </div>}
      {msg && 'error' in msg && <p className="err" role="alert">{msg.error}</p>}
      {msg?.ok && !sel.size && <p className="okmsg" role="status">בוצע</p>}
      {list.length ? <>
        {canEdit && <label className="check" style={{ padding: '10px 14px', borderBottom: '1px solid var(--line)' }}><input type="checkbox" checked={all} onChange={() => setSel(all ? new Set() : new Set(list.map((p) => p.id)))} />בחירת כל {list.length.toLocaleString('he-IL')} המוצגים</label>}
        <div className="tablewrap"><table className="cards"><thead><tr>{canEdit && <th><span className="sr">בחירה</span></th>}<th>שם</th><th>טלפון</th><th>עסק</th><th>עיר</th><th>תגיות</th><th>מצב</th></tr></thead>
          <tbody>{list.slice(0, limit).map((p) => <tr key={p.id} className={canEdit ? 'sel' : ''}>
            {canEdit && <td><input type="checkbox" aria-label={`בחירת ${p.name || p.shown}`} checked={sel.has(p.id)} onChange={() => toggle(p.id)} /></td>}
            <td><Link href={`/contacts/${p.id}`}>{p.name || 'ללא שם'}</Link></td><td><span className="ltr num">{p.shown}</span></td><td className="hide">{p.business}</td><td className="hide">{p.city}</td>
            <td className="hide"><span className="row" style={{ gap: 4 }}>{p.tags.map((t) => <span className="chip" key={t}>{t}</span>)}</span></td><td className="hide-none"><Tag v={CONTACT_STATUS[p.status]} /></td></tr>)}</tbody></table></div>
        {list.length > limit && <p className="empty"><button className="btn" onClick={() => setLimit(limit + 200)}>הצגת עוד לקוחות</button></p>}
      </> : <p className="empty">{people.length ? 'אין לקוחות שמתאימים לחיפוש.' : mode === 'members' ? 'הקבוצה ריקה. הוסיפו אליה לקוחות.' : mode === 'add' ? 'כל הלקוחות כבר בקבוצה.' : 'אין עדיין לקוחות.'}</p>}
    </div>
  );
}
