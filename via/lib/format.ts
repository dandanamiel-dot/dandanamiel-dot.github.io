const TZ = 'Asia/Jerusalem';
export const num = (n: number | string) => Number(n || 0).toLocaleString('he-IL');
export const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : '–');
export const usd = (n: number) => `$${Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const date = (d: Date | string) => new Date(d).toLocaleDateString('he-IL', { timeZone: TZ, day: 'numeric', month: 'numeric', year: 'numeric' });
export const dateTime = (d: Date | string) => new Date(d).toLocaleString('he-IL', { timeZone: TZ, day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });

/** אזהרה על שליחה בלילה או בשבת. מחזיר null כשהמועד סביר. */
export function timingWarning(d: Date): string | null {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: TZ, weekday: 'short', hour: 'numeric', hourCycle: 'h23' }).formatToParts(d).map((p) => [p.type, p.value]));
  const h = Number(parts.hour);
  if ((parts.weekday === 'Fri' && h >= 15) || (parts.weekday === 'Sat' && h < 20)) return 'המועד נופל בשבת. רוב הלקוחות העסקיים לא יראו את ההודעה או יתרעמו עליה';
  if (h < 8 || h >= 20) return 'המועד מחוץ לשעות הפעילות (8:00 עד 20:00)';
  return null;
}
