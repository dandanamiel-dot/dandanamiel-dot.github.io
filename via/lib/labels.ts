export const TEMPLATE_STATUS: Record<string, [string, string]> = {
  draft: ['טיוטה', 'mute'], pending: ['ממתין לאישור מטא', 'wait'], approved: ['מאושר', 'good'], rejected: ['נדחה', 'bad'], paused: ['מושהה', 'bad'], disabled: ['מושבת', 'bad'],
};
export const CAMPAIGN_STATUS: Record<string, [string, string]> = {
  scheduled: ['מתוזמנת', 'wait'], sending: ['בשליחה', 'wait'], done: ['נשלחה', 'good'], canceled: ['בוטלה', 'mute'], failed: ['נעצרה', 'bad'],
};
export const RECIPIENT_STATUS: Record<string, [string, string]> = {
  pending: ['ממתין', 'mute'], sending: ['בשליחה', 'wait'], queued: ['בדרך', 'wait'], sent: ['נשלחה', 'mute'], delivered: ['נמסרה', 'good'], read: ['נקראה', 'good'],
  failed: ['נכשלה', 'bad'], skipped: ['דולג', 'mute'], unknown: ['לא ידוע', 'wait'],
};
export const CONTACT_STATUS: Record<string, [string, string]> = { subscribed: ['מאשר דיוור', 'good'], pending: ['חסר אישור', 'wait'], opted_out: ['הוסר', 'bad'] };
export const CATEGORY: Record<string, string> = { MARKETING: 'שיווקי', UTILITY: 'שירות' };
