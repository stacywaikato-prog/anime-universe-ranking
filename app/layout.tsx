import type { Metadata, Viewport } from 'next';
import Link from 'next/link';
import { IS_LIVE, SITE_NAME, SITE_URL } from '@/lib/config';
import { getViewer } from '@/lib/repo';
import { AccountMenu, NavToggle } from '@/components/nav';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: `${SITE_NAME} — community-ranked anime power scaling`, template: `%s · ${SITE_NAME}` },
  description:
    'Who would win? Anime characters ranked by evidence from canon and weighted community votes, with every score shown as a range.',
  openGraph: { siteName: SITE_NAME, type: 'website' },
  twitter: { card: 'summary_large_image' },
};

export const viewport: Viewport = { themeColor: '#0e1014', width: 'device-width', initialScale: 1 };

const NAV = [
  ['/leaderboard', 'Leaderboard'],
  ['/vote', 'Vote'],
  ['/compare', 'Compare'],
  ['/universes', 'Universes'],
  ['/rankings', 'Rankings'],
  ['/about', 'Method'],
] as const;

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const viewer = await getViewer().catch(() => null);
  return (
    <html lang="en">
      <body className="min-h-screen">
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 btn-primary">Skip to content</a>
        <header className="sticky top-0 z-40 border-b border-line bg-bg/95">
          <nav className="mx-auto flex max-w-6xl items-center gap-6 px-4 py-3" aria-label="Main">
            <Link href="/" className="flex items-center gap-2 font-bold tracking-tight">
              <span aria-hidden className="grid h-7 w-7 place-items-center rounded-md bg-accent text-sm text-accent-ink">AP</span>
              Anime Power Index
            </Link>
            <NavToggle items={NAV.map(([href, label]) => ({ href, label }))} />
            <div className="ml-auto hidden md:block">
              <AccountMenu live={IS_LIVE} viewer={viewer} />
            </div>
          </nav>
        </header>
        {!IS_LIVE && (
          <div className="border-b border-line bg-raised px-4 py-2 text-center text-xs text-muted">
            Demo mode: scores come from seed evidence only, and your votes and rankings stay in this browser.
          </div>
        )}
        <main id="main" className="mx-auto max-w-6xl px-4 py-8">{children}</main>
        <footer className="mt-16 border-t border-line">
          <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-6 text-xs text-faint sm:flex-row sm:justify-between">
            <p>Character data and art courtesy of <a className="link" href="https://anilist.co" rel="noopener">AniList</a>; characters belong to their rights holders.</p>
            <p><Link className="link" href="/about">Methodology</Link> · <Link className="link" href="/icons">Icons list</Link> · <Link className="link" href="/privacy">Privacy</Link></p>
          </div>
        </footer>
      </body>
    </html>
  );
}
