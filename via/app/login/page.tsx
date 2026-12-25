import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { login } from '@/app/actions';
import { Logo } from '@/components/logo';
import { Form } from '@/components/ui';
import { currentUser } from '@/lib/auth';
import { hasDb, one } from '@/lib/db';
export const metadata: Metadata = { title: 'כניסה' };
export const dynamic = 'force-dynamic';
export default async function Login() {
  if (!hasDb() || !(await one('select 1 from users limit 1'))) redirect('/setup');
  if (await currentUser()) redirect('/');
  return (
    <main className="auth"><div>
      <div className="panel"><div className="band"><Logo /></div><h1 style={{ fontSize: 22, margin: '18px 0 14px' }}>ניהול תפוצות וואטסאפ</h1>
        <Form action={login} submit="כניסה">
          <label className="f">אימייל<input name="email" type="email" autoComplete="username" required dir="ltr" /></label>
          <label className="f">סיסמה<input name="password" type="password" autoComplete="current-password" required dir="ltr" /></label>
        </Form></div>
      <p className="small muted">שכחתם סיסמה? מנהל המערכת יכול ליצור לכם משתמש חדש במסך ההגדרות.</p>
    </div></main>
  );
}
