import Link from 'next/link';
export default function NotFound() { return <div className="auth"><div><h1>העמוד לא נמצא</h1><p>ייתכן שהוא נמחק, או שתוקף הקישור פג.</p><div><Link className="btn" href="/">למסך הראשי</Link></div></div></div>; }
