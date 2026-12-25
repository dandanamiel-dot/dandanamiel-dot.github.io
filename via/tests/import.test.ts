import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCsv, parsePasted, parsePicker, parseTable, parseVcf } from '../lib/import.ts';
import { normalizePhone } from '../lib/phone.ts';

test('נרמול מספרים ישראליים', () => {
  for (const s of ['050-123-4567', '0501234567', '501234567', '972501234567', '+972 50 123 4567', '\u200e+972501234567\u200e']) assert.equal(normalizePhone(s), '+972501234567', s);
  assert.equal(normalizePhone('+1 415 555 2671'), '+14155552671');
  for (const s of ['', '123', 'שלום', '05012345']) assert.equal(normalizePhone(s), null);
});
test('vCard מאייפון ומאנדרואיד', () => {
  const r = parseVcf(['BEGIN:VCARD', 'VERSION:3.0', 'N:כהן;דנה;;;', 'FN:דנה כהן', 'ORG:בית הטקסטיל;', 'TEL;type=WORK:03-6123456', 'item1.TEL;type=CELL:+972 50-123-4567', 'item2.ADR;type=WORK:;;הרצל 1;חיפה;;;ישראל', 'END:VCARD',
    'BEGIN:VCARD', 'VERSION:2.1', 'FN;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:=D7=99=D7=95=\r\n=D7=A1=D7=99', 'TEL;CELL:0521112233', 'END:VCARD',
    'BEGIN:VCARD', 'FN:בלי מספר תקין', 'TEL:12', 'END:VCARD', 'BEGIN:VCARD', 'FN:כפול', 'TEL:0521112233', 'END:VCARD'].join('\r\n'));
  assert.deepEqual(r.ok.map((c) => [c.name, c.phone, c.business, c.city]), [['דנה כהן', '+972501234567', 'בית הטקסטיל', 'חיפה'], ['יוסי', '+972521112233', '', '']]);
  assert.equal(r.bad.length, 1); assert.equal(r.dupes, 1);
});
test('CSV עם כותרות, מרכאות ואפס מוביל חסר', () => {
  const r = parseTable(parseCsv('\ufeffשם פרטי,שם משפחה,שם העסק,טלפון נייד,עיר,תגיות\nדנה,כהן,"כהן, ובניו",501234567,חיפה,"סיטונאי, צפון"\n'));
  assert.deepEqual(r.ok[0], { phone: '+972501234567', name: 'דנה כהן', business: 'כהן, ובניו', city: 'חיפה', tags: ['סיטונאי', 'צפון'], notes: '' });
});
test('טבלה בלי כותרות, עם מספרים כמספרים', () => {
  assert.deepEqual(parseTable([['דנה', 501234567], ['יוסי', '052-1112233']]).ok.map((c) => [c.name, c.phone]), [['דנה', '+972501234567'], ['יוסי', '+972521112233']]);
});
test('הדבקה חופשית ובחירה מאנשי הקשר', () => {
  assert.deepEqual(parsePasted('סניף 12 0501234567\n0521234567 סניף 3\n12 050 123 4568').ok.map((c) => [c.name, c.phone]), [['סניף 12', '+972501234567'], ['סניף 3', '+972521234567'], ['12', '+972501234568']]);
  assert.deepEqual(parsePasted('דנה כהן 050-1234567\n052-7654321, בית הטקסטיל\n\nיוסי - 054 111 2233').ok.map((c) => [c.name, c.phone]), [['דנה כהן', '+972501234567'], ['בית הטקסטיל', '+972527654321'], ['יוסי', '+972541112233']]);
  assert.equal(parsePicker([{ name: ['דנה'], tel: ['036123456', '0501234567'] }]).ok[0].phone, '+972501234567');
});
