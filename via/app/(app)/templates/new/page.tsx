import type { Metadata } from 'next';
import { TemplateEditor } from '@/components/template-editor';
import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { isLive } from '@/lib/settings';
export const metadata: Metadata = { title: 'טמפלייט חדש' };
export default async function NewTemplate() {
  if ((await requireUser()).role === 'viewer') redirect('/templates');
  return <><div className="head"><div><h1>טמפלייט חדש</h1><p>מטא בודקת כל נוסח לפני השימוש הראשון. לרוב זה לוקח בין כמה דקות ליממה.</p></div></div><TemplateEditor live={isLive()} /></>;
}
