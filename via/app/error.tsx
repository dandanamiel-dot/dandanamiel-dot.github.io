'use client';
export default function Err({ reset }: { reset: () => void }) {
  return <div className="auth"><div><h1>העמוד לא נטען</h1><p>ייתכן שזו תקלה רגעית בחיבור לשרת או למסד הנתונים.</p><div><button className="btn primary" onClick={reset}>נסו שוב</button></div></div></div>;
}
