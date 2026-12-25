import type { Metadata } from 'next';
import { Importer } from '@/components/importer';
import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { q } from '@/lib/db';
export const metadata: Metadata = { title: 'ייבוא אנשי קשר' };
export default async function Import() {
  if ((await requireUser()).role === 'viewer') redirect('/contacts');
  const groups = await q<{ id: string; name: string }>('select id, name from groups order by name');
  return <><div className="head"><div><h1>ייבוא אנשי קשר</h1><p>לפני השמירה תראו את הרשימה ותוכלו לבחור את מי להוסיף.</p></div></div><Importer groups={groups} /></>;
}
