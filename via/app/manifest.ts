import type { MetadataRoute } from 'next';
export default function manifest(): MetadataRoute.Manifest {
  return { name: 'Via תפוצות', short_name: 'Via תפוצות', lang: 'he', dir: 'rtl', start_url: '/', display: 'standalone', background_color: '#a69483', theme_color: '#a69483',
    icons: [{ src: '/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: '/icon-512.png', sizes: '512x512', type: 'image/png' }] };
}
