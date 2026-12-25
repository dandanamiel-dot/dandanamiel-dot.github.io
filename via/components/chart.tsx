'use client';
import { useState } from 'react';
type Day = { day: string; delivered: number; read: number };
const label = (d: string) => `${Number(d.slice(8))}.${Number(d.slice(5, 7))}`;

/** עמודה לכל יום: נקראו (כהה) ונמסרו אך טרם נקראו (בהיר). הזמן מתקדם מימין לשמאל כמו הכתיבה. */
export function DailyChart({ data }: { data: Day[] }) {
  const [at, setAt] = useState<number | null>(null);
  const W = 720, H = 210, B = 24, L = 38, top = 10;
  const raw = Math.max(4, ...data.map((d) => d.delivered));
  const mag = 10 ** Math.floor(Math.log10(raw)), max = [1, 2, 4, 5, 10].map((m) => m * mag).find((m) => m >= raw)!;
  const step = (W - L) / data.length, w = Math.min(24, step - 2);
  const y = (v: number) => top + (H - B - top) * (1 - v / max);
  const x = (i: number) => W - L - (i + 0.5) * step;
  const every = Math.ceil(data.length / 8);
  if (!data.some((d) => d.delivered)) return <p className="empty">עוד לא נמסרו הודעות בתקופה הזו. הגרף יתמלא אחרי התפוצה הראשונה.</p>;
  return (
    <div className="stack" style={{ gap: 12 }}>
      <div className="legend"><span><i style={{ background: 'var(--series-2)' }} />נקראו</span><span><i style={{ background: 'var(--series-1)' }} />נמסרו, טרם נקראו</span></div>
      <div className="chart" onMouseLeave={() => setAt(null)}>
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="הודעות שנמסרו ונקראו לפי יום">
          {[0, max / 2, max].map((v) => <g key={v}><line x1={0} x2={W - L} y1={y(v)} y2={y(v)} stroke="var(--line)" /><text x={W} y={y(v) + 4} textAnchor="end" direction="ltr" fontSize={13} fill="var(--ink-2)">{v.toLocaleString('he-IL')}</text></g>)}
          {data.map((d, i) => {
            const cx = x(i), unread = d.delivered - d.read, yr = y(d.read), yd = y(d.delivered);
            const cap = (yy: number, base: number) => { const r = Math.min(4, w / 2, base - yy); return `M${cx - w / 2},${base}V${yy + r}q0,${-r} ${r},${-r}h${w - 2 * r}q${r},0 ${r},${r}V${base}z`; };
            return (
              <g key={d.day} opacity={at === null || at === i ? 1 : 0.45} onMouseEnter={() => setAt(i)} onClick={() => setAt(i)}>
                <rect x={cx - step / 2} y={0} width={step} height={H - B} fill="transparent" />
                {d.read > 0 && (unread > 0 ? <rect x={cx - w / 2} y={yr} width={w} height={y(0) - yr} fill="var(--series-2)" /> : <path d={cap(yr, y(0))} fill="var(--series-2)" />)}
                {unread > 0 && <path d={cap(yd, Math.max(yd + 1, d.read ? yr - 2 : y(0)))} fill="var(--series-1)" />}
                {i % every === 0 && <text x={cx} y={H - 5} textAnchor="middle" fontSize={13} fill="var(--ink-2)">{label(d.day)}</text>}
              </g>
            );
          })}
        </svg>
        {at !== null && <div className="tip" style={{ left: `${Math.min(88, Math.max(12, (x(at) / W) * 100))}%` }}><b>{label(data[at].day)}</b> · נמסרו {data[at].delivered} · נקראו {data[at].read}</div>}
      </div>
      <details className="small noprint"><summary>הנתונים כטבלה</summary>
        <div className="scroll" style={{ marginTop: 8 }}><table><thead><tr><th>תאריך</th><th>נמסרו</th><th>נקראו</th></tr></thead>
          <tbody>{data.filter((d) => d.delivered).map((d) => <tr key={d.day}><td>{label(d.day)}</td><td className="num">{d.delivered}</td><td className="num">{d.read}</td></tr>)}</tbody></table></div>
      </details>
    </div>
  );
}
