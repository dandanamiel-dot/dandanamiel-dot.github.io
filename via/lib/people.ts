import { q } from './db';
import { displayPhone } from './phone';
import type { Person } from '@/components/people';
/** where: 'all' | 'in' | 'out' ביחס לקבוצה */
export async function listPeople(where: 'all' | 'in' | 'out' = 'all', groupId: string | null = null): Promise<Person[]> {
  const rows = await q(`select id, phone, name, business, city, tags, status from contacts c
    where $1='all' or (($1='in') = exists (select 1 from group_members m where m.contact_id=c.id and m.group_id=$2::uuid)) order by name='' , name, created_at limit 20000`, [where, groupId]);
  return rows.map((r) => ({ ...r, shown: displayPhone(r.phone) })) as Person[];
}
