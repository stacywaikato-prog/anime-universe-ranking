import { SITE_NAME, SITE_URL } from './config';
import { defaultVersion, getRoster } from './repo';

/** The ranked fighters, best first: used by the Top 100 page's structured data and by /llms.txt. */
export async function rankedFighters() {
  const roster = await getRoster();
  return roster.characters
    .filter((c) => c.is_combatant)
    .map((c) => ({ c, v: defaultVersion(c) }))
    .filter((x): x is typeof x & { v: { entry: { rank: number } } } => Boolean(x.v?.entry?.rank))
    .sort((a, b) => a.v.entry.rank - b.v.entry.rank);
}

/** schema.org data describing the site, for search engines and AI answer engines. */
export const siteJsonLd = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'WebSite',
      '@id': `${SITE_URL}/#website`,
      url: SITE_URL,
      name: SITE_NAME,
      description: 'Who would win? The top 100 anime characters ranked by canon evidence and community head-to-head votes.',
      potentialAction: {
        '@type': 'SearchAction',
        target: { '@type': 'EntryPoint', urlTemplate: `${SITE_URL}/leaderboard?q={search_term_string}` },
        'query-input': 'required name=search_term_string',
      },
    },
    { '@type': 'Organization', '@id': `${SITE_URL}/#org`, name: SITE_NAME, url: SITE_URL, logo: `${SITE_URL}/icon-512.png` },
  ],
};

/** JSON for a <script type="application/ld+json">, safe to inline. */
export const ldJson = (data: unknown) => JSON.stringify(data).replace(/</g, '\\u003c');
