import type { Metadata } from 'next';
import Link from 'next/link';
import { NewsList } from '@/components/news';
import { IS_LIVE } from '@/lib/config';
import { getNews } from '@/lib/news';
import { getRoster } from '@/lib/repo';

export const metadata: Metadata = {
  title: 'Anime and manga news',
  description: 'The latest anime and manga headlines from MyAnimeList, Anime News Network, Anime UK News, Kotaku, IGN and Gameranx, linked to the characters they mention.',
};
export const revalidate = 900;

const SOURCES = ['MyAnimeList', 'Anime News Network', 'Anime UK News', 'Kotaku', 'IGN', 'Gameranx'];
type SP = Promise<{ s?: string; page?: string }>;

export default async function News({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const source = SOURCES.includes(sp.s ?? '') ? sp.s : undefined;
  const page = Math.max(0, Number(sp.page) || 0);
  const [items, roster] = await Promise.all([getNews({ limit: 30, source, page }), getRoster()]);
  const chars = roster.characters.map((c) => ({ id: c.id, slug: c.slug, name: c.name }));
  const href = (s?: string, p = 0) => `/news${s || p ? '?' : ''}${s ? `s=${encodeURIComponent(s)}` : ''}${s && p ? '&' : ''}${p ? `page=${p}` : ''}`;

  return (
    <div className="space-y-8">
      <header className="space-y-3">
        <h1 className="text-5xl sm:text-6xl">News</h1>
        <p className="max-w-3xl text-muted">
          The latest anime and manga headlines, checked every hour. Each story opens on the publisher&apos;s site, and the characters it
          mentions are linked so you can see where they rank.
        </p>
      </header>

      <nav aria-label="Sources" className="flex flex-wrap gap-2">
        {[undefined, ...SOURCES].map((s) => (
          <Link key={s ?? 'all'} href={href(s)} aria-current={source === s ? 'page' : undefined}
            className="border-2 border-ink px-3 py-1.5 text-sm font-bold hover:bg-raised aria-[current=page]:bg-ink aria-[current=page]:text-bg">{s ?? 'All'}</Link>
        ))}
      </nav>

      {!IS_LIVE ? <p className="caption-box">News needs the live site.</p>
        : items.length ? <NewsList items={items} characters={chars} />
        : <div className="card p-6"><p className="font-display text-3xl tracking-wide">No stories yet</p><p className="text-muted">The next hourly check will bring the latest headlines.</p></div>}

      {(page > 0 || items.length === 30) && (
        <nav aria-label="Pages" className="flex justify-between">
          {page > 0 ? <Link className="btn-ghost" href={href(source, page - 1)}>Newer stories</Link> : <span />}
          {items.length === 30 && <Link className="btn-ghost" href={href(source, page + 1)}>Older stories</Link>}
        </nav>
      )}
      <p className="text-xs text-faint">Headlines and short excerpts are shown with a link to each publisher; stories belong to their publishers.</p>
    </div>
  );
}
