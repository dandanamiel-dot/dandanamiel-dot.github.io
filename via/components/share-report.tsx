'use client';
import { useState, useTransition } from 'react';
import { shareReport } from '@/app/actions';
import { CopyShare } from './ui';
export function ShareReport({ campaignId, days, title }: { campaignId?: string; days?: number; title: string }) {
  const [url, setUrl] = useState(''), [valid, setValid] = useState(30), [err, setErr] = useState(''), [busy, start] = useTransition();
  return (
    <div className="stack" style={{ gap: 12 }}>
      <p className="small muted">מי שמקבל את הקישור רואה את הסיכום בלי להתחבר, ובלי שמות או טלפונים של לקוחות.</p>
      {url ? <CopyShare url={url} title={title} /> : <div className="row"><select aria-label="תוקף הקישור" style={{ width: 'auto' }} value={valid} onChange={(e) => setValid(Number(e.target.value))}><option value={7}>בתוקף לשבוע</option><option value={30}>בתוקף ל-30 יום</option><option value={90}>בתוקף ל-90 יום</option></select>
        <button className="btn" disabled={busy} onClick={() => start(async () => { const r = await shareReport({ campaignId, days, validDays: valid }); if ('error' in r) setErr(r.error); else setUrl((r as any).url); })}>{busy ? 'רגע…' : 'יצירת קישור'}</button></div>}
      {err && <p className="err">{err}</p>}
    </div>
  );
}
