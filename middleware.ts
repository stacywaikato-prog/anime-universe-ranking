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

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|og|.*\\.(?:png|jpg|svg|webp)$).*)'],
};
