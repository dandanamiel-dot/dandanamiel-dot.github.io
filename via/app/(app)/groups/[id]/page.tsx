import Link from 'next/link';
import { notFound } from 'next/navigation';
import { deleteGroup, saveGroup } from '@/app/actions';
import { People } from '@/components/people';
import { Act, Form } from '@/components/ui';
import { requireUser } from '@/lib/auth';
import { isUuid, one } from '@/lib/db';
import { listPeople } from '@/lib/people';
export default async function Group({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ add?: string }> }) {
  const u = await requireUser(), { id } = await params, add = !!(await searchParams).add, edit = u.role !== 'viewer';
  const g = isUuid(id) ? await one('select * from groups where id=$1', [id]) : null;
  if (!g) notFound();
  const [members, others] = await Promise.all([listPeople('in', id), add ? listPeople('out', id) : []]);
  const ok = members.filter((m) => m.status === 'subscribed').length;
  return (<>
    <div className="head"><div><h1>{g.name}</h1><p>{g.description && `${g.description}. `}{members.length} לקוחות, {ok} מהם מאשרים דיוור.</p></div>{edit && ok > 0 && <Link className="btn primary" href={`/campaigns/new?group=${id}`}>שליחה לקבוצה</Link>}</div>
    <div className="stack">
      <nav className="tabs" aria-label="תצוגת הקבוצה"><Link href={`/groups/${id}`} aria-current={!add ? 'page' : undefined}>חברי הקבוצה ({members.length})</Link>{edit && <Link href={`/groups/${id}?add=1`} aria-current={add ? 'page' : undefined}>הוספת לקוחות</Link>}</nav>
      <People key={add ? 'a' : 'm'} people={add ? others : members} mode={add ? 'add' : 'members'} groupId={id} canEdit={edit} />
      {edit && <details className="panel"><summary>שינוי שם או מחיקה</summary><div className="stack" style={{ marginTop: 14 }}>
        <Form action={saveGroup} submit="שמירה" done="נשמר"><input type="hidden" name="id" value={id} /><div className="grid2"><label className="f">שם<input name="name" defaultValue={g.name} required /></label><label className="f">תיאור<input name="description" defaultValue={g.description} /></label></div></Form>
        <div><Act className="link danger" run={deleteGroup.bind(null, id)} confirm={`למחוק את הקבוצה "${g.name}"? הלקוחות עצמם יישארו ברשימה.`}>מחיקת הקבוצה</Act></div></div></details>}
    </div>
  </>);
}
