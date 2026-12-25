'use client';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
export function LiveRefresh({ every }: { every: number }) {
  const r = useRouter();
  useEffect(() => { const h = setInterval(() => document.visibilityState === 'visible' && r.refresh(), every); return () => clearInterval(h); }, [r, every]);
  return null;
}
