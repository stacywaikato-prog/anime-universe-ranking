/** @type {import('next').NextConfig} */
// The page Content-Security-Policy is set per request in middleware.ts, with a fresh script nonce.
const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
];

export default {
  poweredByHeader: false,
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
