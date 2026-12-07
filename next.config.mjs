/** @type {import('next').NextConfig} */
const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
  {
    key: 'Content-Security-Policy',
    value: [
      "default-src 'self'",
      "img-src 'self' data: https://s4.anilist.co https://*.supabase.co https://lh3.googleusercontent.com https://cdn.discordapp.com",
      "script-src 'self' 'unsafe-inline'" + (process.env.NODE_ENV === 'development' ? " 'unsafe-eval'" : ''),
      "style-src 'self' 'unsafe-inline'",
      "connect-src 'self' https://*.supabase.co wss://*.supabase.co",
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join('; '),
  },
];

export default {
  poweredByHeader: false,
  // Fonts read from disk by the link-preview images.
  outputFileTracingIncludes: { '/opengraph-image': ['./assets/**'], '/c/[slug]/opengraph-image': ['./assets/**'] },
  // The old vercel.app address forwards to the real domain (sign-in and API routes keep working on both).
  async redirects() {
    return [{
      source: '/:path((?!api/|auth/).*)',
      has: [{ type: 'host', value: 'anime-power-index.vercel.app' }],
      destination: 'https://www.animepowerindex.xyz/:path',
      permanent: true,
    }];
  },
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }];
  },
};
