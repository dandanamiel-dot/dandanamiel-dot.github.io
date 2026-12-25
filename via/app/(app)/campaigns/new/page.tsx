import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Composer } from '@/components/composer';
import { requireUser } from '@/lib/auth';
import { isUuid, one, q } from '@/lib/db';
import { getSettings, isLive } from '@/lib/settings';
export const metadata: Metadata = { title: 'תפוצה חדשה' };
export default async function NewCampaign({ searchParams }: { searchParams: Promise<{ group?: string; template?: string; copy?: string }> }) {
  if ((await requireUser()).role === 'viewer') redirect('/campaigns');
  const p = await searchParams;
  const [templates, groups, total, s, c] = await Promise.all([
    q("select id, name, category, body, footer, buttons, image_id from templates where status='approved' and not archived and is_demo=$1 order by created_at desc", [!isLive()]),
    q("select g.id, g.name, count(c.id)::int as ok from groups g left join group_members m on m.group_id=g.id left join contacts c on c.id=m.contact_id and c.status='subscribed' group by g.id order by g.name"),
    one("select count(*)::int as n from contacts where status='subscribed'"), getSettings(),
    isUuid(p.copy) ? one('select * from campaigns where id=$1', [p.copy]) : undefined,
  ]);
  const ids = new Set(groups.map((g) => g.id));
  return <><div className="head"><h1>תפוצה חדשה</h1></div>
    <Composer templates={templates as any} groups={groups as any} total={total!.n} template={c?.template_id ?? p.template} group={ids.has(p.group) ? p.group : ''} live={isLive()} cost={{ MARKETING: s.costMarketing, UTILITY: s.costUtility }} dailyLimit={s.dailyLimit}
      copy={c && { name: `${c.name} (עותק)`, values: c.values, image: c.image_id, all: c.all_contacts, include: c.include_groups.filter((g: string) => ids.has(g)), exclude: c.exclude_groups.filter((g: string) => ids.has(g)) }} /></>;
}
