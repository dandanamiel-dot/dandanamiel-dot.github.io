import { q } from './db';

export type Settings = {
  businessName: string; dailyLimit: number; costMarketing: number; costUtility: number; optOutReply: string; joinReply: string;
  sender: null | { sid: string; status: string; name: string; quality: string; limit: string; webhookOk: boolean; checkedAt: string };
};
/** המחירים הם הערכה לישראל (Meta + 0.005$ של Twilio), וניתנים לעדכון במסך ההגדרות. */
export const DEFAULTS: Settings = {
  businessName: 'Via', dailyLimit: 250, costMarketing: 0.0403, costUtility: 0.0103,
  optOutReply: 'הוסרתם מרשימת התפוצה של Via ולא תקבלו מאיתנו הודעות נוספות. כדי להצטרף שוב, השיבו "הצטרפות".',
  joinReply: 'תודה שהצטרפתם לעדכונים של Via! נעדכן אתכם על מלאי, מבצעים וחדשות. להסרה בכל שלב השיבו "הסר".',
  sender: null,
};
export async function getSettings(): Promise<Settings> {
  const rows = await q('select key, value from settings');
  return { ...DEFAULTS, ...Object.fromEntries(rows.map((r) => [r.key, r.value])) };
}
export async function saveSettings(patch: Partial<Settings>) {
  for (const [k, v] of Object.entries(patch))
    await q('insert into settings (key, value) values ($1,$2) on conflict (key) do update set value=excluded.value', [k, JSON.stringify(v)]);
}

export function appUrl() {
  const u = process.env.APP_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL && `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`) || 'http://localhost:3000';
  return u.replace(/\/+$/, '');
}
export const senderNumber = () => (process.env.TWILIO_WHATSAPP_NUMBER || '').replace(/^whatsapp:/, '').replace(/[^\d+]/g, '');
/** מחובר באמת ל-Twilio. אחרת: מצב הדגמה, שבו שום הודעה לא יוצאת. */
export const isLive = () => !!(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && senderNumber());
