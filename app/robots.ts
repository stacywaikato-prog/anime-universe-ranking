import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/config';

export default function robots(): MetadataRoute.Robots {
  return { rules: [{ userAgent: '*', allow: '/', disallow: ['/api/', '/account', '/moderate', '/rankings/edit', '/auth/'] }],
           sitemap: `${SITE_URL}/sitemap.xml` };
}
