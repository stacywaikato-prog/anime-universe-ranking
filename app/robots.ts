import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/config';

const PRIVATE = ['/api/', '/account', '/moderate', '/rankings/edit', '/auth/'];
// AI search and answer engines, named so it's clear they're welcome to read and cite the public pages.
const AI_BOTS = ['GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-SearchBot', 'PerplexityBot', 'Google-Extended', 'Applebot-Extended'];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: '*', allow: '/', disallow: PRIVATE },
      { userAgent: AI_BOTS, allow: '/', disallow: PRIVATE },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
