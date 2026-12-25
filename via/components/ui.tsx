'use client';
import { useState, useTransition, type ReactNode } from 'react';
import type { Result } from '@/app/actions';

export function Tag({ v }: { v?: [string, string] }) { return v ? <span className={`tag ${v[1]}`}>{v[0]}</span> : null; }

/** טופס שמריץ פעולת שרת ומציג שגיאה או אישור */
export function Form({ action, children, submit, done, reset, className = 'stack' }: { action: (p: unknown, f: FormData) => Promise<Result>; children: ReactNode; submit: string; done?: string; reset?: boolean; className?: string }) {
  const [state, setState] = useState<Result | null>(null);
  const [busy, start] = useTransition();
  return (
    <form className={className} onSubmit={(e) => {
      e.preventDefault(); // לא דרך action, כדי שהשדות לא יימחקו כשיש שגיאה
      const form = e.currentTarget, data = new FormData(form);
      start(async () => { const r = await action(null, data); setState(r ?? null); if (r?.ok && reset) form.reset(); });
    }}>
      {children}
      {state && 'error' in state && <p className="err" role="alert">{state.error}</p>}
      {state?.ok && done && <p className="okmsg" role="status">{done}</p>}
      <div><button className="btn primary" disabled={busy}>{busy ? 'רגע…' : submit}</button></div>
    </form>
  );
}
/** כפתור לפעולה אחת, עם אישור לפני פעולה שאי אפשר לבטל */
export function Act({ run, children, confirm, className = 'btn', done }: { run: () => Promise<Result<any>>; children: ReactNode; confirm?: string; className?: string; done?: string }) {
  const [busy, start] = useTransition();
  const [msg, setMsg] = useState<{ e?: string; k?: string }>({});
  return (
    <span className="row" style={{ display: 'inline-flex' }}>
      <button type="button" className={className} disabled={busy} onClick={() => {
        if (confirm && !window.confirm(confirm)) return;
        start(async () => { const r = await run(); setMsg(r && 'error' in r ? { e: r.error } : { k: done }); });
      }}>{busy ? 'רגע…' : children}</button>
      {msg.e && <span className="err small" role="alert">{msg.e}</span>}
      {msg.k && <span className="tag good" role="status">{msg.k}</span>}
    </span>
  );
}
export function CopyShare({ url, title }: { url: string; title: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="stack" style={{ gap: 10 }}>
      <input readOnly value={url} className="ltr" onFocus={(e) => e.target.select()} aria-label="קישור לשיתוף" />
      <div className="row">
        <button type="button" className="btn sm" onClick={async () => { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000); }}>{copied ? 'הועתק' : 'העתקת קישור'}</button>
        <a className="btn sm" target="_blank" rel="noreferrer" href={`https://wa.me/?text=${encodeURIComponent(`${title}\n${url}`)}`}>שליחה בוואטסאפ</a>
        <a className="btn sm" href={`mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(url)}`}>שליחה במייל</a>
      </div>
    </div>
  );
}
