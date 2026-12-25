import type { Button } from '@/lib/template';
/** תצוגה מקדימה של ההודעה כפי שתיראה ללקוח */
export function Bubble({ body, footer, buttons, image, highlight }: { body: string; footer?: string; buttons: Button[]; image?: string | null; highlight?: boolean }) {
  const parts = body.split(/(\{\{[^{}]+\}\})/);
  return (
    <div className="phone"><div className="bubble">
      {image && <img src={image} alt="תמונת ההודעה" />}
      <div className="txt">{body ? parts.map((p, i) => (p.startsWith('{{') ? <mark key={i}>{highlight ? p.slice(2, -2).trim() : p}</mark> : p)) : <span className="muted">כאן תופיע ההודעה</span>}</div>
      {footer && <div className="ft">{footer}</div>}
      {buttons.map((b, i) => <div className="b" key={i}>{b.title || 'כפתור'}</div>)}
    </div></div>
  );
}
