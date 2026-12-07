import type { MetadataRoute } from 'next';

// Used when someone adds the site to their phone's home screen.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Anime Power Index',
    short_name: 'Power Index',
    description: 'Vote on who would win and compare rankings with friends.',
    start_url: '/',
    display: 'standalone',
    background_color: '#ffffff',
    theme_color: '#d7000f',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
