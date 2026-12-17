import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/config';
import { getRoster } from '@/lib/repo';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { characters } = await getRoster();
  const pages = ['', '/leaderboard', '/play', '/compare', '/universes', '/rankings', '/leaderboard/fans', '/versus', '/news', '/forum', '/rules', '/terms', '/about', '/icons', '/contact', '/media', '/privacy'];
  return [
    ...pages.map((p) => ({ url: `${SITE_URL}${p}`, changeFrequency: 'daily' as const, priority: p ? 0.8 : 1 })),
    ...characters.map((c) => ({ url: `${SITE_URL}/c/${c.slug}`, changeFrequency: 'daily' as const, priority: 0.6 })),
  ];
}
