import { createHash, randomBytes, scrypt as _scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { hasDb, one, q } from './db';

/** שגיאה שמותר להציג למשתמש כמו שהיא */
export class UserError extends Error {}

const scrypt = promisify(_scrypt) as (p: string, s: Buffer, n: number) => Promise<Buffer>;
const COOKIE = 'via_session';
const DAYS = 14;
export type Role = 'admin' | 'editor' | 'viewer';
export type User = { id: string; email: string; name: string; role: Role };
export const ROLE_LABEL: Record<Role, string> = { admin: 'מנהל', editor: 'עורך', viewer: 'צפייה בלבד' };

const sha = (s: string) => createHash('sha256').update(s).digest('hex');

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  return `${salt.toString('hex')}:${(await scrypt(password, salt, 64)).toString('hex')}`;
}
export async function checkPassword(password: string, stored: string) {
  const [salt, hash] = stored.split(':');
  const got = await scrypt(password, Buffer.from(salt, 'hex'), 64);
  return timingSafeEqual(got, Buffer.from(hash, 'hex'));
}
export function safeEqual(a: string, b: string) {
  return timingSafeEqual(Buffer.from(sha(a)), Buffer.from(sha(b)));
}

export async function createSession(userId: string) {
  const token = randomBytes(32).toString('base64url');
  const expires = new Date(Date.now() + DAYS * 864e5);
  await q('delete from sessions where expires_at < now()');
  await q('insert into sessions (token_hash, user_id, expires_at) values ($1,$2,$3)', [sha(token), userId, expires]);
  (await cookies()).set(COOKIE, token, {
    httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production' && !process.env.INSECURE_COOKIES, path: '/', expires,
  });
}
export async function endSession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await q('delete from sessions where token_hash=$1', [sha(token)]);
  jar.delete(COOKIE);
}

export const currentUser = cache(async (): Promise<User | null> => {
  if (!hasDb()) return null;
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  return (await one<User>(
    `select u.id, u.email, u.name, u.role from sessions s join users u on u.id = s.user_id
     where s.token_hash=$1 and s.expires_at > now()`, [sha(token)])) ?? null;
});

export async function requireUser(): Promise<User> {
  const u = await currentUser();
  if (!u) redirect('/login');
  return u;
}
/** לכל פעולה שמשנה נתונים. משתמש "צפייה בלבד" נחסם כאן, לא רק בממשק. */
export async function requireEditor(): Promise<User> {
  const u = await requireUser();
  if (u.role === 'viewer') throw new UserError('אין לך הרשאה לבצע שינויים');
  return u;
}
export async function requireAdmin(): Promise<User> {
  const u = await requireUser();
  if (u.role !== 'admin') throw new UserError('הפעולה מותרת למנהלים בלבד');
  return u;
}
export async function audit(user: User, action: string, detail = '') {
  await q('insert into audit (user_name, action, detail) values ($1,$2,$3)', [user.name, action, detail]);
}
