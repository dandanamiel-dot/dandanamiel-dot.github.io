import Link from 'next/link';
import type { ReactNode } from 'react';
import { Bottom, Side } from '@/components/nav';
import { Logo } from '@/components/logo';
import { requireUser } from '@/lib/auth';
import { one } from '@/lib/db';
import { isLive } from '@/lib/settings';
export default async function AppLayout({ children }: { children: ReactNode }) {
  const u = await requireUser();
  const unread = (await one('select count(*)::int as n from contacts where unread > 0'))!.n;
  return (
    <div className="shell">
      <Side unread={unread} user={u.name} />
      <div>
        <Link href="/" className="topbar"><Logo /></Link>
        {!isLive() && <p className="demo">מצב הדגמה: שום הודעה לא נשלחת באמת, והתוצאות מדומות. <Link href="/settings">חיבור ל-Twilio</Link></p>}
        <main className="main">{children}</main>
      </div>
      <Bottom unread={unread} />
    </div>
  );
}
