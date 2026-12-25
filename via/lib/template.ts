export type Variable = { key: string; sample: string };
export type Button = { type: 'URL'; title: string; url: string } | { type: 'QUICK_REPLY'; title: string; id: string };
export type TemplateInput = { name: string; category: 'MARKETING' | 'UTILITY'; body: string; footer: string; buttons: Button[]; variables: Variable[] };

export const OPT_OUT_ID = 'VIA_OPT_OUT';
export const OPT_OUT_BUTTON: Button = { type: 'QUICK_REPLY', title: 'הסרה מהרשימה', id: OPT_OUT_ID };
export const JOIN_WORD = 'הצטרפות';
const OPT_OUT_WORDS = ['הסר', 'הסרה', 'הסירו', 'הסירו אותי', 'תסירו אותי', 'הסרה מהרשימה', 'stop', 'unsubscribe'];
const JOIN_WORDS = [JOIN_WORD, 'הצטרף', 'start', 'join'];
const clean = (s: string) => s.trim().toLowerCase().replace(/[.!?"'״׳]+/g, '').trim();
export const isOptOut = (body: string, payload = '') => payload === OPT_OUT_ID || OPT_OUT_WORDS.includes(clean(body));
export const isJoin = (body: string) => JOIN_WORDS.includes(clean(body));

/** משתנים שמתמלאים לבד מכרטיס הלקוח, עם ערך חלופי כשהשדה ריק (וואטסאפ דוחה משתנה ריק). */
export const CONTACT_FIELDS: Record<string, { field: 'name' | 'business' | 'city'; fallback: string; sample: string }> = {
  'שם': { field: 'name', fallback: 'לקוח יקר', sample: 'דנה' },
  'עסק': { field: 'business', fallback: 'העסק שלכם', sample: 'בית הטקסטיל' },
  'עיר': { field: 'city', fallback: 'האזור שלכם', sample: 'חיפה' },
};

const TOKEN = /\{\{\s*([^{}]+?)\s*\}\}/g;
export const tokensIn = (body: string) => [...new Set([...body.matchAll(TOKEN)].map((m) => m[1]))];

export function validateTemplate(t: TemplateInput): string | null {
  const body = t.body.trim();
  if (!t.name.trim()) return 'צריך לתת שם לטמפלייט';
  if (!body) return 'גוף ההודעה ריק';
  if (body.length > 1024) return 'גוף ההודעה ארוך מ-1,024 תווים';
  if (t.footer.length > 60) return 'השורה התחתונה מוגבלת ל-60 תווים';
  if (/^\{\{/.test(body) || /\}\}$/.test(body)) return 'מטא לא מאשרת הודעה שמתחילה או נגמרת במשתנה. הוסיפו טקסט לפניו או אחריו';
  if (/\}\}\s*\{\{/.test(body)) return 'צריך טקסט בין שני משתנים צמודים';
  if (/\n{3,}/.test(body)) return 'אי אפשר להשאיר יותר משורה ריקה אחת ברצף';
  for (const k of tokensIn(body)) if (!t.variables.find((v) => v.key === k)?.sample.trim()) return `חסרה דוגמה למשתנה "${k}"`;
  if (tokensIn(body).length * 3 > body.replace(TOKEN, '').trim().split(/\s+/).length) return 'יש יותר מדי משתנים ביחס לטקסט, ומטא תדחה את ההודעה. הוסיפו מלל קבוע';
  for (const b of t.buttons) {
    if (!b.title.trim()) return 'יש כפתור בלי טקסט';
    if (b.title.length > 20) return `הטקסט בכפתור "${b.title}" ארוך מ-20 תווים`;
    if (b.type === 'URL' && !/^https?:\/\/[^\s]+\.[^\s]+$/.test(b.url)) return `הקישור בכפתור "${b.title}" לא תקין. הוא צריך להתחיל ב-https://`;
  }
  if (t.buttons.filter((b) => b.type === 'URL').length > 2) return 'אפשר עד שני כפתורי קישור';
  return null;
}

/** {{שם}} הופך ל-{{1}} לפי סדר ההופעה, כפי שמטא דורשת. */
export function numbered(body: string) {
  const keys = tokensIn(body);
  return { keys, text: body.replace(TOKEN, (_, k) => `{{${keys.indexOf(k) + 1}}}`) };
}
const flat = (s: string) => s.replace(/[\n\r\t]+/g, ' ').replace(/ {2,}/g, ' ').trim();

export function buildContent(t: TemplateInput, imageBase: string | null, imageFile: string | null) {
  const { keys, text } = numbered(t.body.trim());
  const variables: Record<string, string> = {};
  keys.forEach((k, i) => (variables[i + 1] = flat(t.variables.find((v) => v.key === k)!.sample)));
  const actions = t.buttons.map((b) => (b.type === 'URL' ? { type: b.type, title: b.title, url: b.url } : { type: b.type, title: b.title, id: b.id }));
  const types: Record<string, unknown> = {};
  if (imageFile || actions.length || t.footer) {
    const card: Record<string, unknown> = { title: text };
    if (t.footer) card.subtitle = t.footer;
    if (actions.length) card.actions = actions;
    if (imageFile) {
      const n = keys.length + 1;
      card.media = [`${imageBase}/m/{{${n}}}`]; // משתנה, כדי שאפשר יהיה להחליף תמונה בכל תפוצה בלי אישור מחדש
      variables[n] = imageFile;
    }
    types['twilio/card'] = card;
  } else types['twilio/text'] = { body: text };
  return { friendly_name: t.name.slice(0, 60), language: 'he', variables, types };
}

type ContactLike = { name: string; business: string; city: string };
export function valueFor(key: string, values: Record<string, string>, c: ContactLike) {
  const auto = CONTACT_FIELDS[key];
  return flat(auto ? c[auto.field] || auto.fallback : values[key] ?? '');
}
export function contentVariables(body: string, values: Record<string, string>, c: ContactLike, imageFile: string | null) {
  const { keys } = numbered(body);
  const out: Record<string, string> = {};
  keys.forEach((k, i) => (out[i + 1] = valueFor(k, values, c)));
  if (imageFile) out[keys.length + 1] = imageFile;
  return out;
}
export const renderBody = (body: string, values: Record<string, string>, c: ContactLike) =>
  body.replace(TOKEN, (_, k) => valueFor(k, values, c) || `{{${k}}}`);

export const metaName = (id: string) => `via_${id.replace(/-/g, '').slice(0, 16)}`;

export const STARTERS: { title: string; hint: string; t: TemplateInput }[] = [
  { title: 'מלאי חדש הגיע', hint: 'שיווקי', t: { name: 'מלאי חדש הגיע', category: 'MARKETING', footer: '',
    body: 'שלום {{שם}},\nהגיע אלינו מלאי חדש: {{מוצר}}.\nהכמויות מוגבלות, ואפשר להזמין כבר עכשיו בהודעה חוזרת או דרך הנציג שלכם.\nצוות Via',
    variables: [{ key: 'שם', sample: 'דנה' }, { key: 'מוצר', sample: 'סט מצעי כותנה 200 חוטים' }], buttons: [OPT_OUT_BUTTON] } },
  { title: 'חזר למלאי', hint: 'שיווקי', t: { name: 'חזר למלאי', category: 'MARKETING', footer: '',
    body: 'שלום {{שם}},\nחדשות טובות: {{מוצר}} חזר למלאי וזמין להזמנה.\nרוצים שנשריין לכם כמות? השיבו להודעה הזו.\nצוות Via',
    variables: [{ key: 'שם', sample: 'דנה' }, { key: 'מוצר', sample: 'סדרת מגבות ספא' }], buttons: [{ type: 'QUICK_REPLY', title: 'שריינו לי', id: 'RESERVE' }, OPT_OUT_BUTTON] } },
  { title: 'מבצע', hint: 'שיווקי', t: { name: 'מבצע ללקוחות עסקיים', category: 'MARKETING', footer: '',
    body: 'שלום {{שם}},\nמבצע ללקוחות העסקיים של Via: {{פרטי המבצע}}.\nהמבצע בתוקף עד {{תאריך סיום}} או עד גמר המלאי.\nלפרטים ולהזמנות השיבו להודעה הזו.',
    variables: [{ key: 'שם', sample: 'דנה' }, { key: 'פרטי המבצע', sample: '15% הנחה על כל כלי ההגשה' }, { key: 'תאריך סיום', sample: '31.1' }], buttons: [OPT_OUT_BUTTON] } },
  { title: 'קטלוג חדש', hint: 'שיווקי', t: { name: 'קטלוג חדש', category: 'MARKETING', footer: '',
    body: 'שלום {{שם}},\nהקטלוג החדש של Via כבר באוויר: {{שם הקטלוג}}.\nמוזמנים לעיין ולבחור את הפריטים לעונה הקרובה.',
    variables: [{ key: 'שם', sample: 'דנה' }, { key: 'שם הקטלוג', sample: 'קולקציית חורף 2026' }], buttons: [{ type: 'URL', title: 'לצפייה באתר', url: 'https://www.viahome.co.il/' }, OPT_OUT_BUTTON] } },
  { title: 'שעות פעילות בחג', hint: 'שיווקי', t: { name: 'שעות פעילות בחג', category: 'MARKETING', footer: '',
    body: 'שלום {{שם}},\nלקראת {{שם החג}} נעבוד בשעות הבאות: {{שעות}}.\nכדי לקבל הזמנות לפני החג, מומלץ להזמין עד {{מועד אחרון}}.\nתודה, צוות Via',
    variables: [{ key: 'שם', sample: 'דנה' }, { key: 'שם החג', sample: 'פסח' }, { key: 'שעות', sample: 'ראשון עד רביעי, 9:00 עד 14:00' }, { key: 'מועד אחרון', sample: 'יום שני בצהריים' }], buttons: [OPT_OUT_BUTTON] } },
  { title: 'עדכון על הזמנה', hint: 'שירות', t: { name: 'עדכון על הזמנה קיימת', category: 'UTILITY', footer: '',
    body: 'שלום {{שם}},\nעדכון לגבי ההזמנה שלכם מספר {{מספר הזמנה}}: {{עדכון}}.\nלשאלות אפשר להשיב להודעה הזו.\nצוות Via',
    variables: [{ key: 'שם', sample: 'דנה' }, { key: 'מספר הזמנה', sample: '10452' }, { key: 'עדכון', sample: 'המשלוח יצא ויגיע מחר עד 14:00' }], buttons: [] } },
];
