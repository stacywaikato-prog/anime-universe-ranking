import type { Metadata, Viewport } from 'next';
import { headers } from 'next/headers';
import Link from 'next/link';
import { IS_LIVE, SITE_NAME, SITE_URL } from '@/lib/config';
import { ErrorReporter } from '@/components/error-reporter';
import { AccountMenu, NavToggle, ThemeToggle } from '@/components/nav';
import '@fontsource/noto-sans-jp/latin-400.css';
import '@fontsource/noto-sans-jp/latin-700.css';
import '@fontsource/noto-sans-jp/latin-900.css';
import '@fontsource/bangers/latin-400.css';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  appleWebApp: { title: 'Power Index', capable: true, statusBarStyle: 'default' },
  alternates: { canonical: './' },
  title: { default: `${SITE_NAME}: Who Would Win? Anime Power Levels Ranked`, template: `%s · ${SITE_NAME}` },
  description:
    'Who would win? Anime characters ranked by evidence from canon and weighted community votes, with every score shown as a range.',
  openGraph: { siteName: SITE_NAME, type: 'website' },
  twitter: { card: 'summary_large_image' },
};

export const viewport: Viewport = {
  themeColor: [{ media: '(prefers-color-scheme: light)', color: '#ffffff' }, { media: '(prefers-color-scheme: dark)', color: '#121212' }],
  width: 'device-width', initialScale: 1,
};

const NAV = [
  ['/leaderboard', 'Leaderboard'],
  ['/play', 'Play'],
  ['/vote', 'Vote'],
  ['/compare', 'Compare'],
  ['/universes', 'Universes'],
  ['/rankings', 'Rankings'],
  ['/media', 'Media'],
  ['/forum', 'Forum'],
  ['/news', 'News'],
  ['/about', 'Method'],
] as const;

const THEME_SCRIPT = `try{var t=localStorage.getItem('theme');document.documentElement.dataset.theme=t==='dark'||t==='light'?t:(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light')}catch(e){}`;

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // This request's script nonce, set by middleware.ts. Reading it renders each page per request.
  const nonce = (await headers()).get('x-nonce') ?? undefined;
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Set the theme before first paint: saved choice, else the device setting. */}
        <script nonce={nonce} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="min-h-screen">
        <ErrorReporter />
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 btn-primary">Skip to content</a>
        <header className="sticky top-0 z-40 border-b-[3px] border-ink bg-bg">
          <nav className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3 xl:gap-6" aria-label="Main">
            <Link href="/" className="flex items-center gap-2.5">
              <span aria-hidden lang="ja" className="grid h-9 w-9 place-items-center border-2 border-ink bg-accent text-xl font-black text-accent-ink">力</span>
              <span className="font-display text-xl leading-none sm:text-2xl">Anime Power Index</span>
            </Link>
            <NavToggle items={NAV.map(([href, label]) => ({ href, label }))} />
            <div className="flex items-center gap-2 xl:ml-auto">
              <ThemeToggle />
              <AccountMenu live={IS_LIVE} />
            </div>
          </nav>
        </header>
        {!IS_LIVE && (
          <div className="border-b border-line bg-raised px-4 py-2 text-center text-xs text-muted">
            Demo mode: scores come from seed evidence only, and your votes and rankings stay in this browser.
          </div>
        )}
        <main id="main" className="mx-auto max-w-6xl px-4 py-8">{children}</main>
        <footer className="mt-20 border-t-[3px] border-ink">
          <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-6 text-sm text-faint sm:flex-row sm:justify-between">
            <p className="max-w-md">Fan site, not affiliated with any publisher or studio. Characters and their art © their respective owners; data via <a className="link" href="https://anilist.co" rel="noopener">AniList</a>. Rights holder? <Link className="link" href="/contact?about=takedown">Request a takedown</Link>.</p>
            <p className="flex flex-wrap gap-x-4 gap-y-1"><Link className="link" href="/about">Methodology</Link><Link className="link" href="/rules">Forum rules</Link><Link className="link" href="/terms">Terms</Link><Link className="link" href="/privacy">Privacy</Link><Link className="link" href="/icons">Icons list</Link><Link className="link" href="/contact">Contact</Link></p>
          </div>
        </footer>
      </body>
    </html>
  );
}
