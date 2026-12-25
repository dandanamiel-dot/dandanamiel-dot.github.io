import { parsePhoneNumberFromString } from 'libphonenumber-js';

/** מנרמל מספר לפורמט בינלאומי (+9725...). ברירת המחדל היא ישראל. */
export function normalizePhone(raw: unknown): string | null {
  let s = String(raw ?? '').replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '').trim();
  if (!s) return null;
  if (/^5\d{8}$/.test(s)) s = '0' + s; // אקסל מוחק את האפס המוביל
  if (/^972\d{8,9}$/.test(s)) s = '+' + s;
  const p = parsePhoneNumberFromString(s, 'IL');
  if (!p?.isValid() || (p.countryCallingCode === '972' && p.nationalNumber.length > 10)) return null; // הספרייה מקבלת גם תאים קוליים ארוכים
  return p.number;
}
export function displayPhone(e164: string) {
  const p = parsePhoneNumberFromString(e164);
  if (!p) return e164;
  return p.country === 'IL' ? p.formatNational() : p.formatInternational();
}
