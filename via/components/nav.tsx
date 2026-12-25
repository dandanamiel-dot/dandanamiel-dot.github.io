'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { logout } from '@/app/actions';
import { Icon } from './icons';
import { Logo } from './logo';

const ITEMS: [string, string, string][] = [
  ['/', 'ראשי', 'home'], ['/campaigns', 'תפוצות', 'send'], ['/groups', 'קבוצות', 'group'], ['/contacts', 'לקוחות', 'people'],
  ['/inbox', 'הודעות נכנסות', 'inbox'], ['/templates', 'טמפלייטים', 'template'], ['/reports', 'דוחות', 'chart'], ['/settings', 'הגדרות', 'gear'], ['/guide', 'מדריך', 'help'],
];
const useActive = () => { const p = usePathname(); return (h: string) => ((h === '/' ? p === '/' : p.startsWith(h)) ? 'page' as const : undefined); };

export function Side({ unread, user }: { unread: number; user: string }) {
  const on = useActive();
  return (
    <nav className="side" aria-label="ניווט ראשי">
      <Link href="/" className="brand"><Logo /></Link>
      {ITEMS.map(([h, l, i]) => <Link key={h} href={h} className="nav" aria-current={on(h)}><Icon n={i} />{l}{h === '/inbox' && unread > 0 && <span className="count">{unread}</span>}</Link>)}
      <div className="foot"><div>{user}</div><button className="link" onClick={() => logout()}>יציאה</button></div>
    </nav>
  );
}
export function Bottom({ unread }: { unread: number }) {
  const on = useActive(), path = usePathname(), ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => { if (ref.current) ref.current.open = false; }, [path]);
  const main = ['/', '/campaigns', '/groups', '/contacts'];
  return (
    <nav className="bottom" aria-label="ניווט ראשי">
      {ITEMS.filter(([h]) => main.includes(h)).map(([h, l, i]) => <Link key={h} href={h} aria-current={on(h)}><Icon n={i} size={22} />{l}</Link>)}
      <details ref={ref}>
        <summary><Icon n="more" size={22} />עוד{unread > 0 && <span className="count">{unread}</span>}</summary>
        <div className="sheet">
          {ITEMS.filter(([h]) => !main.includes(h)).map(([h, l]) => <Link key={h} href={h}>{l}{h === '/inbox' && unread > 0 && <span className="count" style={{ position: 'static', marginInlineStart: 8 }}>{unread}</span>}</Link>)}
          <button className="link" onClick={() => logout()}>יציאה</button>
        </div>
      </details>
    </nav>
  );
}
