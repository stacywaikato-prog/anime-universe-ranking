/** @type {import('next').NextConfig} */
// The page Content-Security-Policy is set per request in middleware.ts, with a fresh script nonce.
const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
];

// Bots that get the page's title, description and canonical in the <head> of the first HTML, instead of
// streamed in later. This is Next.js's own default list with Googlebot added: Search Console kept reporting
// compare pages as "Duplicate without user-selected canonical" although each one names its canonical.
// Everyone else keeps the faster streamed page.
const HTML_LIMITED_BOTS =
  /Googlebot|[\w-]+-Google|Google-[\w-]+|Chrome-Lighthouse|Slurp|DuckDuckBot|baiduspider|yandex|sogou|bitlybot|tumblr|vkShare|quora link preview|redditbot|ia_archiver|Bingbot|BingPreview|applebot|facebookexternalhit|facebookcatalog|Twitterbot|LinkedInBot|Slackbot|Discordbot|WhatsApp|SkypeUriPreview|Yeti|googleweblight/i;

export default {
  poweredByHeader: false,
  htmlLimitedBots: HTML_LIMITED_BOTS,
  // Fonts read from disk by the link-preview images.
  outputFileTracingIncludes: { '/opengraph-image': ['./assets/**'], '/c/[slug]/opengraph-image': ['./assets/**'] },
  async redirects() {
    return [
      // Common guesses at the method and character addresses go to the real pages.
      { source: '/method', destination: '/about', permanent: true },
      { source: '/methodology', destination: '/about', permanent: true },
      { source: '/character/:slug', destination: '/c/:slug', permanent: true },
      // The old vercel.app address forwards to the real domain (sign-in and API routes keep working on both).
      {
        source: '/:path((?!api/|auth/).*)',
        has: [{ type: 'host', value: 'anime-power-index.vercel.app' }],
        destination: 'https://www.animepowerindex.xyz/:path',
        permanent: true,
      },
    ];
  },
  async headers() {
    return [
      { source: '/:path*', headers: securityHeaders },
      // API routes and files skip the middleware, so they get a locked-down policy of their own.
      { source: '/api/:path*', headers: [{ key: 'Content-Security-Policy', value: "default-src 'none'; frame-ancestors 'none'" }] },
    ];
  },
};
