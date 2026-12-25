import twilio from 'twilio';
import { appUrl } from './settings';

/** קורא את גוף הבקשה רק אם החתימה של Twilio תקינה. */
export async function verified(req: Request): Promise<Record<string, string> | null> {
  const token = process.env.TWILIO_AUTH_TOKEN;
  const signature = req.headers.get('x-twilio-signature');
  if (!token || !signature) return null;
  const params = Object.fromEntries(new URLSearchParams(await req.text()));
  const u = new URL(req.url);
  return twilio.validateRequest(token, signature, appUrl() + u.pathname + u.search, params) ? params : null;
}
