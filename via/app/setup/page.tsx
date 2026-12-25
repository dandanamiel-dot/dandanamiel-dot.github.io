import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { setupFirstAdmin } from '@/app/actions';
import { Logo } from '@/components/logo';
import { Form } from '@/components/ui';
import { hasDb, one } from '@/lib/db';
export const metadata: Metadata = { title: 'התקנה' };
export const dynamic = 'force-dynamic';

export default async function Setup() {
  let problem = '';
  if (!hasDb()) problem = 'אין עדיין מסד נתונים. ב-Vercel פתחו את הפרויקט, עברו ללשונית Storage, צרו מסד Neon Postgres וחברו אותו לפרויקט. אחר כך הריצו Redeploy.';
  else if (!process.env.SETUP_KEY) problem = 'חסר משתנה הסביבה SETUP_KEY. הוסיפו אותו ב-Vercel תחת Settings ואז Environment Variables, עם קוד שרק אתם מכירים, והריצו Redeploy.';
  else {
    try { if (await one('select 1 from users limit 1')) redirect('/login'); }
    catch (e: any) { if (e?.digest) throw e; problem = e?.code === '42P01' ? 'המסד מחובר אבל הטבלאות עוד לא נוצרו. הריצו Redeploy ב-Vercel, והן ייווצרו לבד.' : 'אי אפשר להתחבר למסד הנתונים. בדקו את DATABASE_URL.'; }
  }
  return (
    <main className="auth"><div>
      <div className="band"><Logo /></div>
      <div><h1>הקמת המערכת</h1><p className="muted">{problem ? 'נשאר צעד אחד לפני שאפשר להתחיל.' : 'יוצרים את המנהל הראשון. את שאר המשתמשים מוסיפים אחר כך במסך ההגדרות.'}</p></div>
      <div className="panel">{problem ? <p>{problem}</p> : (
        <Form action={setupFirstAdmin} submit="יצירת המנהל וכניסה">
          <label className="f">קוד התקנה<input name="key" type="password" required dir="ltr" autoComplete="off" /><small>הערך של SETUP_KEY</small></label>
          <label className="f">שם מלא<input name="name" required autoComplete="name" /></label>
          <label className="f">אימייל<input name="email" type="email" required dir="ltr" autoComplete="username" /></label>
          <label className="f">סיסמה<input name="password" type="password" required minLength={10} dir="ltr" autoComplete="new-password" /><small>לפחות 10 תווים</small></label>
        </Form>)}</div>
    </div></main>
  );
}
