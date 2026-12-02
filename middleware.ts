import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { IS_LIVE, SUPABASE_ANON_KEY, SUPABASE_URL } from './lib/config';

// Refreshes the Supabase session cookie on navigation. No-op in demo mode.
export async function middleware(request: NextRequest) {
  let response = NextResponse.next({ request });
  if (!IS_LIVE) return response;
  const supabase = createServerClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });
  await supabase.auth.getUser();
  return response;
}

// Only routes that read the session on the server. Public pages stay static; the browser
// client refreshes its own token, so running auth on every page view is unnecessary cost.
export const config = {
  matcher: ['/account/:path*', '/moderate/:path*', '/rankings/:path*', '/forum/:path*', '/u/:path*', '/versus', '/leaderboard/fans', '/api/account/:path*', '/auth/:path*'],
};
