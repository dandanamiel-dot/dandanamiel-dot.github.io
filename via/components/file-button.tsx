'use client';
/** כפתור קובץ בעברית. הכפתור המובנה של הדפדפן מופיע בשפת המכשיר. */
export function FileButton({ text, onPick, ...rest }: { text: string; onPick: (files: FileList | null) => void; accept: string; multiple?: boolean }) {
  return (
    <label className="btn file">{text}
      <input type="file" className="sr" {...rest} onChange={(e) => { onPick(e.target.files); }} onClick={(e) => { e.currentTarget.value = ''; }} />
    </label>
  );
}
