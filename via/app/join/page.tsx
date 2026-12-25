import type { Metadata } from 'next';
import QR from 'qrcode';
import { Print } from '@/components/print';
import { getSettings, isLive, senderNumber } from '@/lib/settings';
import { JOIN_WORD } from '@/lib/template';
export const metadata: Metadata = { title: 'הצטרפות לעדכונים', robots: { index: false } };
export const dynamic = 'force-dynamic';
// ההצטרפות היא הודעת וואטסאפ מהלקוח עצמו, כך שהאישור מתועד ואי אפשר לרשום מישהו אחר
export default async function Join() {
  const s = await getSettings();
  const url = `https://wa.me/${senderNumber().replace('+', '')}?text=${encodeURIComponent(JOIN_WORD)}`;
  const svg = isLive() ? await QR.toString(url, { type: 'svg', margin: 0 }) : '';
  return <main className="auth"><div style={{ textAlign: 'center' }}>
    <p style={{ fontSize: 44, fontWeight: 800, lineHeight: 1 }}>{s.businessName}</p>
    <div><h1>מלאי חדש ומבצעים, ישר לוואטסאפ</h1><p className="muted" style={{ marginTop: 6 }}>לוחצים, שולחים את ההודעה שכבר כתובה, וזהו. אפשר לבקש הסרה בכל רגע.</p></div>
    {isLive() ? <><a className="btn primary noprint" href={url}>הצטרפות בוואטסאפ</a><div style={{ width: 200, margin: '0 auto' }} role="img" aria-label="ברקוד להצטרפות בוואטסאפ" dangerouslySetInnerHTML={{ __html: svg }} /><p className="small muted">סריקה במצלמת הטלפון פותחת את ההודעה</p><div><Print /></div></> : <p className="warn">העמוד יפעל אחרי שיחובר מספר וואטסאפ.</p>}
  </div></main>;
}
