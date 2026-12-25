'use client';
import { useState } from 'react';
import { FileButton } from './file-button';
/** מכווץ בדפדפן ל-JPEG ומעלה. תמונה מהנייד יורדת מכמה MB לכמה מאות KB. */
export function ImageInput({ value, onChange, label, hint }: { value: string | null; onChange: (id: string | null) => void; label: string; hint?: string }) {
  const [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const pick = async (f?: File) => {
    if (!f) return;
    setBusy(true); setErr('');
    try {
      const bmp = await createImageBitmap(f), k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
      const cv = document.createElement('canvas'); cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k);
      const g = cv.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(bmp, 0, 0, cv.width, cv.height);
      const blob = await new Promise<Blob>((ok, no) => cv.toBlob((b) => (b ? ok(b) : no()), 'image/jpeg', 0.85));
      const r = await fetch('/api/image', { method: 'POST', body: blob }), j = await r.json();
      if (!r.ok) throw new Error(j.error);
      onChange(j.id);
    } catch (e) { setErr(e instanceof Error && /[א-ת]/.test(e.message) ? e.message : 'לא הצלחנו להעלות את התמונה. נסו קובץ JPG או PNG'); }
    setBusy(false);
  };
  return (
    <div className="f"><span>{label}</span><div><FileButton text={value ? 'החלפת התמונה' : 'בחירת תמונה'} accept="image/*" onPick={(f) => pick(f?.[0])} /></div>
      {hint && <small>{hint}</small>}{busy && <small>מעלה…</small>}{err && <span className="err" role="alert">{err}</span>}
      {value && <div><button type="button" className="link" onClick={() => onChange(null)}>הסרת התמונה</button></div>}</div>
  );
}
