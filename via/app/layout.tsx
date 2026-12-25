import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import '@fontsource-variable/assistant';
import '@fontsource-variable/heebo';
import './globals.css';

export const metadata: Metadata = { title: { default: 'Via תפוצות', template: '%s · Via תפוצות' }, description: 'ניהול ושליחת תפוצות וואטסאפ ללקוחות Via', appleWebApp: { capable: true, title: 'Via תפוצות' } };
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#ffffff' };
export default function Root({ children }: { children: ReactNode }) { return <html lang="he" dir="rtl"><body>{children}</body></html>; }
