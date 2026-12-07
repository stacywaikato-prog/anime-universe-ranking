export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
export const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '';
/** Live mode needs a Supabase project. Without one the site runs on seed data (demo mode). */
export const IS_LIVE = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
/** The live site's address. Production always uses the custom domain; previews and local dev use their own. */
export const PRODUCTION_URL = 'https://www.animepowerindex.xyz';
const isProduction = (process.env.VERCEL_ENV ?? process.env.NEXT_PUBLIC_VERCEL_ENV) === 'production';
export const SITE_URL = (isProduction ? PRODUCTION_URL : (process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000')).replace(/\/$/, '');

/** True when a request's Origin header is this site (any of its addresses), so form posts from other sites are refused. */
export function isSameSite(origin: string | null, host: string | null) {
  if (!origin) return true;
  try {
    const o = new URL(origin).host;
    return o === host || o === new URL(SITE_URL).host || o === 'animepowerindex.xyz' || o === 'www.animepowerindex.xyz'
      || (o.startsWith('anime-power-index') && o.endsWith('.vercel.app'));
  } catch { return false; }
}
export const SITE_NAME = 'Anime Power Index';
