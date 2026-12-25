import { normalizePhone } from './phone.ts';

export type Draft = { phone: string; name: string; business: string; city: string; tags: string[]; notes: string };
export type ParseResult = { ok: Draft[]; bad: { name: string; phone: string }[]; dupes: number };
type Loose = Partial<Record<'name' | 'business' | 'city' | 'notes', string>> & { phones: string[]; tags?: string[] };

const isMobile = (p: string) => !p.startsWith('+972') || p.startsWith('+9725');

/** מאחד רשומות גולמיות: בוחר מספר אחד לכל איש קשר (עדיפות לנייד), מסיר כפולים, ומפריד מספרים לא תקינים. */
export function finalize(rows: Loose[]): ParseResult {
  const ok = new Map<string, Draft>();
  const bad: ParseResult['bad'] = [];
  let dupes = 0;
  for (const r of rows) {
    const valid = r.phones.map(normalizePhone).filter((p): p is string => !!p);
    const phone = valid.find(isMobile) ?? valid[0];
    const name = (r.name ?? '').trim();
    if (!phone) {
      if (name || r.phones.some(Boolean)) bad.push({ name, phone: r.phones.filter(Boolean).join(', ') });
      continue;
    }
    if (ok.has(phone)) { dupes++; continue; }
    ok.set(phone, {
      phone, name: name.slice(0, 120), business: (r.business ?? '').trim().slice(0, 120), city: (r.city ?? '').trim().slice(0, 80),
      tags: r.tags ?? [], notes: (r.notes ?? '').trim().slice(0, 1000),
    });
  }
  return { ok: [...ok.values()], bad, dupes };
}

// ---- vCard (ייצוא אנשי קשר מאייפון ומאנדרואיד) ----
const decoder = new TextDecoder('utf-8');
function quotedPrintable(s: string) {
  const bytes: number[] = [];
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '=' && /^[0-9A-Fa-f]{2}$/.test(s.slice(i + 1, i + 3))) { bytes.push(parseInt(s.slice(i + 1, i + 3), 16)); i += 2; }
    else bytes.push(...new TextEncoder().encode(s[i]));
  }
  return decoder.decode(new Uint8Array(bytes));
}
const unescape = (s: string) => s.replace(/\\n/gi, ' ').replace(/\\([,;:\\])/g, '$1').trim();

export function parseVcf(text: string): ParseResult {
  const lines: string[] = [];
  for (const line of text.replace(/\r\n?/g, '\n').split('\n')) {
    const prev = lines[lines.length - 1];
    if (/^[ \t]/.test(line) && lines.length) lines[lines.length - 1] += line.slice(1);
    else if (prev && /QUOTED-PRINTABLE/i.test(prev.split(':')[0]) && prev.endsWith('=')) lines[lines.length - 1] = prev.slice(0, -1) + line;
    else lines.push(line);
  }
  const rows: Loose[] = [];
  let cur: Loose | null = null;
  let structured = '';
  for (const line of lines) {
    const i = line.indexOf(':');
    if (i < 0) continue;
    const head = line.slice(0, i).split(';');
    const key = head[0].replace(/^item\d+\./i, '').toUpperCase();
    let value = line.slice(i + 1);
    if (head.some((h) => /QUOTED-PRINTABLE/i.test(h))) value = quotedPrintable(value);
    if (key === 'BEGIN') { cur = { phones: [] }; structured = ''; }
    else if (!cur) continue;
    else if (key === 'FN') cur.name = unescape(value);
    else if (key === 'N') { const p = value.split(/(?<!\\);/).map(unescape); structured = [p[1], p[2], p[0]].filter(Boolean).join(' '); }
    else if (key === 'TEL') cur.phones.push(value.replace(/^tel:/i, '').trim());
    else if (key === 'ORG') cur.business = unescape(value.split(/(?<!\\);/)[0]);
    else if (key === 'ADR') cur.city = unescape(value.split(/(?<!\\);/)[3] ?? '');
    else if (key === 'END') { cur.name ||= structured || cur.business; if (cur.phones.length) rows.push(cur); cur = null; }
  }
  return finalize(rows);
}

// ---- טבלאות: CSV, אקסל והדבקה ----
export function parseCsv(text: string): string[][] {
  text = text.replace(/^\ufeff/, '');
  const first = text.split('\n')[0];
  const sep = ['\t', ';', ','].sort((a, b) => first.split(b).length - first.split(a).length)[0];
  const out: string[][] = [[]];
  let cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; } else cell += c; }
    else if (c === '"' && !cell) quoted = true;
    else if (c === sep) { out[out.length - 1].push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; out[out.length - 1].push(cell); cell = ''; out.push([]); }
    else cell += c;
  }
  out[out.length - 1].push(cell);
  return out.filter((r) => r.some((c) => c.trim()));
}

const HEADERS: [keyof Loose | 'first' | 'last', RegExp][] = [
  ['phones', /טלפון|נייד|סלולרי|פלאפון|phone|mobile|^tel|whatsapp|ווטסאפ/i],
  ['business', /עסק|חברה|חנות|company|business|organi[sz]ation/i],
  ['first', /שם פרטי|first name|given name/i],
  ['last', /שם משפחה|last name|family name/i],
  ['city', /עיר|יישוב|city/i],
  ['tags', /תגית|תגיות|סיווג|סוג לקוח|tag|label/i],
  ['notes', /הערות|הערה|note/i],
  ['name', /שם|name/i],
];

export function parseTable(rows: unknown[][]): ParseResult {
  const text = (v: unknown) => (v == null ? '' : String(v).trim());
  const header = (rows[0] ?? []).map(text);
  const hasHeader = header.length > 0 && !header.some((c) => normalizePhone(c));
  const cols = hasHeader ? header.map((h) => HEADERS.find(([, re]) => re.test(h))?.[0]) : [];
  if (hasHeader && cols.includes('phones')) {
    return finalize(rows.slice(1).map((r) => {
      const get = (k: string) => r.filter((_, i) => cols[i] === k).map(text).filter(Boolean);
      return {
        phones: get('phones'), name: get('name')[0] || [...get('first'), ...get('last')].join(' '),
        business: get('business')[0], city: get('city')[0], notes: get('notes').join(' '),
        tags: get('tags').flatMap((t) => t.split(/[,;|]/)).map((t) => t.trim()).filter(Boolean),
      };
    }));
  }
  // אין כותרות מוכרות: העמודה שנראית כמו טלפון היא הטלפון, והטקסט הראשון הוא השם
  return finalize(rows.map((r) => {
    const cells = r.map(text).filter(Boolean);
    const phones = cells.filter((c) => normalizePhone(c));
    const words = cells.filter((c) => !normalizePhone(c));
    return { phones: phones.length ? phones : [''], name: words[0], business: words[1] };
  }));
}

/** הדבקה חופשית: שורה לכל איש קשר, שם ומספר בכל סדר. */
export function parsePasted(text: string): ParseResult {
  return finalize(text.split(/\n/).map((l) => l.trim()).filter(Boolean).map((line) => {
    const m = line.match(/[+(]?\d[\d\s().-]{6,}\d/);
    // "סניף 12 0501234567": אם הרצף כולו לא מספר תקין, מורידים ממנו מילים מההתחלה או מהסוף
    const parts = m?.[0].split(/\s+/) ?? [];
    let phone = m?.[0] ?? '';
    if (phone && !normalizePhone(phone)) for (let i = 1; i < parts.length; i++) {
      const hit = [parts.slice(i).join(' '), parts.slice(0, -i).join(' ')].find((x) => normalizePhone(x));
      if (hit) { phone = hit; break; }
    }
    const name = (phone ? line.replace(/\s+/g, ' ').replace(phone.replace(/\s+/g, ' '), ' ') : line).replace(/[\t,;|:]+/g, ' ').replace(/\s+-\s*$|^\s*-\s+/g, '').replace(/\s+/g, ' ').trim();
    return { phones: [phone], name };
  }));
}
export function parsePicker(list: { name?: string[]; tel?: string[] }[]): ParseResult {
  return finalize(list.map((c) => ({ phones: c.tel ?? [], name: c.name?.[0] })));
}
