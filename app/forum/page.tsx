import type { Metadata } from 'next';
import Link from 'next/link';
import { UserAvatar } from '@/components/nav';
import { IS_LIVE } from '@/lib/config';
import { FORUM_CATEGORIES, authorName, categoryLabel, timeAgo } from '@/lib/social';
import { forumList } from '@/lib/social-server';

export const metadata: Metadata = { title: 'Forum', description: 'Argue matchups, share rankings and recommend series with other fans.' };

type SP = Promise<{ c?: string; page?: string }>;

export default async function Forum({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const category = FORUM_CATEGORIES.some(([k]) => k === sp.c) ? sp.c! : null;
  const page = Math.max(0, Number(sp.page) || 0);
  const threads = await forumList(category, page);
  const href = (c: string | null, p = 0) => `/forum${c || p ? '?' : ''}${c ? `c=${c}` : ''}${c && p ? '&' : ''}${p ? `page=${p}` : ''}`;

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-3">
          <h1 className="text-5xl sm:text-6xl">Forum</h1>
          <p className="text-muted">Argue matchups, share rankings and recommend series. Read the <Link className="link" href="/rules">forum rules</Link> before posting.</p>
        </div>
        <Link href={`/forum/new${category ? `?c=${category}` : ''}`} className="btn-primary">Start a thread</Link>
      </header>

      <nav aria-label="Categories" className="flex flex-wrap gap-2">
        {[[null, 'All'] as const, ...FORUM_CATEGORIES].map(([k, l]) => (
          <Link key={l} href={href(k)} aria-current={category === k ? 'page' : undefined}
            className="border-2 border-ink px-3 py-1.5 text-sm font-bold hover:bg-raised aria-[current=page]:bg-ink aria-[current=page]:text-bg">{l}</Link>
        ))}
      </nav>

      {!IS_LIVE ? (
        <p className="caption-box">The forum needs the live site.</p>
      ) : threads.length ? (
        <ul className="card divide-y divide-rule">
          {threads.map((t) => (
            <li key={t.id}>
              <Link href={`/forum/t/${t.id}`} className="flex gap-4 px-4 py-4 hover:bg-raised">
                <UserAvatar src={t.author?.avatar_url ?? null} name={authorName(t.author)} size={44} />
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    {t.pinned && <span className="bg-accent px-1.5 text-xs font-bold text-accent-ink">Pinned</span>}
                    {t.locked && <span className="border border-ink px-1.5 text-xs font-bold">Locked</span>}
                    <span className="text-lg font-bold">{t.title}</span>
                  </span>
                  <span className="mt-0.5 block truncate text-muted">{t.excerpt}</span>
                  <span className="mt-1 block text-sm text-faint">
                    {authorName(t.author)} in {categoryLabel(t.category)}, last post {timeAgo(t.last_post_at)}
                  </span>
                </span>
                <span className="shrink-0 text-center">
                  <span className="font-display block text-3xl leading-none">{t.reply_count}</span>
                  <span className="text-xs text-muted">{t.reply_count === 1 ? 'reply' : 'replies'}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <div className="card space-y-3 p-6">
          <p className="font-display text-3xl tracking-wide">No threads here yet</p>
          <p className="text-muted">Be the first to start one.</p>
          <Link href={`/forum/new${category ? `?c=${category}` : ''}`} className="btn-primary">Start a thread</Link>
        </div>
      )}

      {(page > 0 || threads.length === 30) && (
        <nav aria-label="Pages" className="flex justify-between">
          {page > 0 ? <Link className="btn-ghost" href={href(category, page - 1)}>Newer threads</Link> : <span />}
          {threads.length === 30 && <Link className="btn-ghost" href={href(category, page + 1)}>Older threads</Link>}
        </nav>
      )}
    </div>
  );
}
