import type { Counts } from '@/lib/stats';
import { num, pct, usd } from '@/lib/format';
export function Results({ c }: { c: Counts }) {
  return <dl className="stats">
    <div><dt>נשלחו</dt><dd>{num(c.sent)}</dd><small>מתוך {num(c.total)}</small></div>
    <div><dt>נמסרו</dt><dd>{pct(c.delivered, c.sent + c.failed)}</dd><small>{num(c.delivered)} הודעות</small></div>
    <div><dt>נקראו</dt><dd>{pct(c.read, c.delivered)}</dd><small>{num(c.read)} הודעות</small></div>
    <div><dt>השיבו</dt><dd>{num(c.replied)}</dd><small>{num(c.failed)} נכשלו</small></div>
    <div><dt>עלות משוערת</dt><dd>{usd(c.cost)}</dd></div>
  </dl>;
}
