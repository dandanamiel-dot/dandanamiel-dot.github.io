'use client';
import { useEffect, useState, useTransition } from 'react';
import { markRead, replyTo } from '@/app/actions';
export function Reply({ id, open, canEdit }: { id: string; open: boolean; canEdit: boolean }) {
  const [text, setText] = useState(''), [err, setErr] = useState(''), [busy, start] = useTransition();
  useEffect(() => { markRead(id); }, [id]);
  if (!canEdit) return null;
  if (!open) return <p className="warn">אפשר לענות בחופשיות רק תוך 24 שעות מההודעה האחרונה של הלקוח. אחרי זה וואטסאפ מאפשרת רק טמפלייט מאושר.</p>;
  return <form className="stack" style={{ gap: 10 }} onSubmit={(e) => { e.preventDefault(); start(async () => { const r = await replyTo(id, text); if ('error' in r) setErr(r.error); else { setErr(''); setText(''); } }); }}>
    <label className="f"><span className="sr">תשובה</span><textarea value={text} maxLength={1500} onChange={(e) => setText(e.target.value)} placeholder="כתיבת תשובה" style={{ minHeight: 76 }} /></label>
    {err && <p className="err" role="alert">{err}</p>}<div><button className="btn primary" disabled={busy || !text.trim()}>{busy ? 'שולח…' : 'שליחה'}</button></div></form>;
}
