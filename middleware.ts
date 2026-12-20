import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { IS_LIVE, SUPABASE_ANON_KEY, SUPABASE_URL } from './lib/config';

// Pages that only work when signed in. Signed-out visitors go straight to sign-in, then back.
const SIGN_IN_FIRST: [RegExp, string][] = [
  [/^\/vote\/?$/, 'vote'],
  [/^\/forum\/new\/?$/, 'post'],
  [/^\/rankings\/edit\/?$/, 'rank'],
];

// Routes that read the session on the server, so the Supabase cookie is refreshed for them.
// Every other page skips that call: the browser client refreshes its own token.
const SESSION_ROUTES = /^\/(vote|account|moderate|rankings|forum|u|versus|leaderboard\/fans|api\/account|auth)(\/|$)/;

// API routes and the sign-in callback return JSON or redirects, not pages; next.config.mjs covers the API's policy.
const NOT_A_PAGE = /^\/(api|auth)(\/|$)/;

/**
 * The page policy. Scripts run only if they carry this request's nonce, or were loaded by one that does
 * ('strict-dynamic'), so an injected inline script can't run. Styles keep 'unsafe-inline': React's style
 * attributes need it, and inline styles can't run code.
 */
function contentSecurityPolicy(nonce: string) {
  const dev = process.env.NODE_ENV === 'development';
  return [
    "default-src 'self'",
    "img-src 'self' data: https://s4.anilist.co https://*.supabase.co https://lh3.googleusercontent.com https://cdn.discordapp.com",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ''}`,
    "style-src 'self' 'unsafe-inline'",
    "connect-src 'self' https://*.supabase.co wss://*.supabase.co",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ');
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isPage = !NOT_A_PAGE.test(pathname);

  // A fresh nonce for every page view. Next.js reads it from the request's policy header and puts it on its
  // own scripts; app/layout.tsx puts it on the theme script.
  const nonce = isPage ? btoa(crypto.randomUUID()) : '';
  const csp = isPage ? contentSecurityPolicy(nonce) : '';
  if (isPage) {
    request.headers.set('x-nonce', nonce);
    request.headers.set('Content-Security-Policy', csp);
  }
  const next = () => {
    const res = NextResponse.next({ request });
    if (isPage) res.headers.set('Content-Security-Policy', csp);
    return res;
  };

  let response = next();
  if (!IS_LIVE || !SESSION_ROUTES.test(pathname)) return response;

  // Refreshes the Supabase session cookie on navigation.
  const supabase = createServerClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = next();
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });
  const { data: { user } } = await supabase.auth.getUser();
  const gate = !user && SIGN_IN_FIRST.find(([re]) => re.test(pathname));
  if (gate) {
    const url = request.nextUrl.clone();
    url.pathname = '/signin';
    url.search = `?next=${encodeURIComponent(pathname + request.nextUrl.search)}&reason=${gate[1]}`;
    return NextResponse.redirect(url);
  }
  return response;
}

export const config = {
  matcher: [
    // Every page, so each gets its own nonce. Static files, images and link prefetches skip it.
    {
      source: '/((?!api/|_next/static|_next/image|.*\\.[a-z0-9]+$).*)',
      missing: [
        { type: 'header', key: 'next-router-prefetch' },
        { type: 'header', key: 'purpose', value: 'prefetch' },
      ],
    },
    // Signed-in API routes still need the session cookie refreshed.
    '/api/account/:path*',
  ],
};
