import test from 'node:test';
import assert from 'node:assert/strict';
import { buildContent, contentVariables, isJoin, isOptOut, OPT_OUT_BUTTON, OPT_OUT_ID, STARTERS, validateTemplate } from '../lib/template.ts';

const base = { name: 'x', category: 'MARKETING' as const, footer: '', buttons: [], variables: [{ key: 'מוצר', sample: 'מגבות' }] };
test('כל הנוסחים המוכנים תקינים', () => { for (const s of STARTERS) assert.equal(validateTemplate(s.t), null, s.title); });
test('כללי מטא נאכפים', () => {
  assert.match(validateTemplate({ ...base, body: '{{מוצר}} הגיע היום למחסן שלנו' })!, /מתחילה או נגמרת/);
  assert.match(validateTemplate({ ...base, body: 'הגיע היום למחסן שלנו {{מוצר}}' })!, /מתחילה או נגמרת/);
  assert.match(validateTemplate({ ...base, body: 'הגיע אלינו {{מוצר}} {{שם}} היום למחסן של החברה' })!, /צמודים/);
  assert.match(validateTemplate({ ...base, body: 'הגיע אלינו {{דגם}} היום למחסן של החברה' })!, /חסרה דוגמה/);
});
test('בניית התוכן ל-Twilio עם תמונה וכפתורים', () => {
  const t = { ...base, body: 'שלום {{שם}}, הגיע {{מוצר}} למחסן. שוב תודה {{שם}} מכולנו', variables: [{ key: 'שם', sample: 'דנה' }, { key: 'מוצר', sample: 'מגבות' }], buttons: [OPT_OUT_BUTTON] };
  const c: any = buildContent(t, 'https://a.co', 'img.jpg');
  assert.equal(c.types['twilio/card'].title, 'שלום {{1}}, הגיע {{2}} למחסן. שוב תודה {{1}} מכולנו');
  assert.deepEqual(c.types['twilio/card'].media, ['https://a.co/m/{{3}}']);
  assert.deepEqual(c.variables, { 1: 'דנה', 2: 'מגבות', 3: 'img.jpg' });
  assert.equal(c.types['twilio/card'].actions[0].id, OPT_OUT_ID);
  assert.deepEqual(contentVariables(t.body, { 'מוצר': 'סט\nמצעים' }, { name: '', business: '', city: '' }, 'b.jpg'), { 1: 'לקוח יקר', 2: 'סט מצעים', 3: 'b.jpg' });
});
test('זיהוי הסרה והצטרפות', () => {
  for (const s of ['הסר', ' הסרה. ', 'STOP', 'הסירו אותי']) assert.ok(isOptOut(s), s);
  assert.ok(isOptOut('כל טקסט', OPT_OUT_ID));
  for (const s of ['תודה, אל תסיר', 'אפשר הסרה של פריט מההזמנה?']) assert.ok(!isOptOut(s), s);
  assert.ok(isJoin('הצטרפות'));
});
