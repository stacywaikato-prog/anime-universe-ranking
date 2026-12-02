import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { UserAvatar } from '@/components/nav';
import { IS_LIVE } from '@/lib/config';
import { FAVOURITE_KINDS, categoryLabel, timeAgo } from '@/lib/social';
import { forumByUser, getMyHandle, getProfile } from '@/lib/social-server';

type Params = Promise<{ handle: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { handle } = await params;
  const p = IS_LIVE ? await getProfile(handle).catch(() => null) : null;
  if (!p) return { title: 'Profile not found', robots: { index: false } };
  const name = p.display_name || p.handle;
  return { title: `${name} (@${p.handle})`, description: p.bio ?? `${name}'s favourite fighters and series on Anime Power Index.` };
}

export default async function ProfilePage({ params }: { params: Params }) {
  const { handle } = await params;
  if (!IS_LIVE) return <p className="text-muted">Profiles need the live site.</p>;
  const [p, threads, me] = await Promise.all([getProfile(handle), forumByUser(handle), getMyHandle().catch(() => null)]);
  if (!p) notFound();
  const name = p.display_name || p.handle;
  const favCount = FAVOURITE_KINDS.reduce((n, [k]) => n + (p.favourites[k]?.length ?? 0), 0);

  return (
    <div className="space-y-12">
      <header className="flex flex-col gap-6 sm:flex-row sm:items-start">
        <div className="shadow-[5px_5px_0_var(--color-shadow)]"><UserAvatar src={p.avatar_url} name={name} size={140} /></div>
        <div className="min-w-0 flex-1 space-y-4">
          <div>
            <h1 className="text-5xl break-words sm:text-6xl">{name}</h1>
            <p className="mt-2 text-muted">@{p.handle}
              {p.role !== 'member' && <span className="ml-2 border-2 border-ink bg-ink px-2 py-0.5 text-xs font-bold text-bg">{p.role === 'admin' ? 'Admin' : 'Moderator'}</span>}
            </p>
          </div>
          {p.bio && <p className="bubble ml-4 max-w-2xl text-lg">{p.bio}</p>}
          <dl className="flex flex-wrap gap-3">
            {[['Votes cast', p.votes], ['Forum posts', p.posts], ['Joined', new Date(p.joined).toLocaleDateString('en-NZ', { month: 'short', year: 'numeric' })]].map(([k, v]) => (
              <div key={k} className="card px-4 py-2">
                <dt className="text-xs text-muted">{k}</dt>
                <dd className="font-display text-3xl tracking-wide">{v}</dd>
              </div>
            ))}
          </dl>
          <div className="flex flex-wrap gap-3">
            <Link href={`/u/${p.handle}/ranking`} className="btn-ghost">{p.is_owner ? 'My ranking' : 'Their ranking'}</Link>
            {me && !p.is_owner && <Link href={`/versus?a=${me}&b=${p.handle}`} className="btn-primary">Compare with me</Link>}
            {p.is_owner && <Link href="/account" className="btn-primary">Edit profile</Link>}
          </div>
        </div>
      </header>

      <section aria-labelledby="picks">
        <h2 id="picks" className="mb-1 text-3xl">Most picked fighters</h2>
        <p className="mb-4 text-muted">The characters {p.is_owner ? 'you have' : `${name} has`} voted for most often.</p>
        {p.top_picks.length ? (
          <ol className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {p.top_picks.map((c, i) => (
              <li key={c.slug}>
                <Link href={`/c/${c.slug}`} className="card group block p-2 hover:bg-raised">
                  <div className="relative">
                    <div className="aspect-[4/5] overflow-hidden border-2 border-ink bg-raised">
                      {c.image_url && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={c.image_url} alt="" className="h-full w-full object-cover object-top" />
                      )}
                    </div>
                    <span className="font-display absolute left-1 top-1 border-2 border-ink bg-accent px-2 text-xl text-accent-ink">{i + 1}</span>
                  </div>
                  <span className="mt-2 block truncate font-bold group-hover:underline">{c.name}</span>
                  <span className="block truncate text-sm text-muted">{c.universe}</span>
                  <span className="text-sm font-bold">{c.wins} {c.wins === 1 ? 'pick' : 'picks'}</span>
                </Link>
              </li>
            ))}
          </ol>
        ) : (
          <p className="caption-box">{p.is_owner ? 'No votes yet. ' : 'No votes yet.'}
            {p.is_owner && <Link className="link" href="/vote">Cast your first vote</Link>}</p>
        )}
      </section>

      <section aria-labelledby="favs">
        <h2 id="favs" className="mb-4 text-3xl">Favourite series</h2>
        {favCount ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {FAVOURITE_KINDS.map(([k, label]) => (
              <div key={k} className="card">
                <h3 className="border-b-[3px] border-ink bg-ink px-4 py-2 text-2xl tracking-wide text-bg">{label}</h3>
                {p.favourites[k]?.length ? (
                  <ol className="divide-y divide-rule">
                    {p.favourites[k]!.map((t, i) => (
                      <li key={t} className="flex gap-3 px-4 py-2"><span className="font-display w-5 text-lg text-accent">{i + 1}</span><span>{t}</span></li>
                    ))}
                  </ol>
                ) : <p className="px-4 py-3 text-sm text-muted">None added yet.</p>}
              </div>
            ))}
          </div>
        ) : (
          <p className="caption-box">{p.is_owner ? <>Add your favourite anime, manga, manhwa and manhua. <Link className="link" href="/account">Edit profile</Link></> : `${name} hasn't added favourites yet.`}</p>
        )}
      </section>

      {p.is_owner && p.recent && (
        <section aria-labelledby="recent">
          <h2 id="recent" className="mb-1 text-3xl">Your recent votes</h2>
          <p className="mb-4 text-muted">Only you can see this list.</p>
          {p.recent.length ? (
            <ul className="card divide-y divide-rule">
              {p.recent.map((r) => {
                const winA = r.result === 'a', winB = r.result === 'b';
                return (
                  <li key={r.at + r.a_slug + r.b_slug} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3">
                    <Link href={`/c/${r.a_slug}`} className={`hover:underline ${winA ? 'font-bold text-accent' : ''}`}>{r.a_name}</Link>
                    <span className="font-display text-lg">vs</span>
                    <Link href={`/c/${r.b_slug}`} className={`hover:underline ${winB ? 'font-bold text-accent' : ''}`}>{r.b_name}</Link>
                    <span className="ml-auto text-sm text-muted">{r.result === 'tie' ? 'Too close' : `${winA ? r.a_name : r.b_name} wins`}, {timeAgo(r.at)}</span>
                  </li>
                );
              })}
            </ul>
          ) : <p className="caption-box">No votes yet. <Link className="link" href="/vote">Start voting</Link></p>}
        </section>
      )}

      <section aria-labelledby="threads">
        <h2 id="threads" className="mb-4 text-3xl">Forum threads</h2>
        {threads.length ? (
          <ul className="card divide-y divide-rule">
            {threads.map((t) => (
              <li key={t.id}>
                <Link href={`/forum/t/${t.id}`} className="flex flex-wrap items-baseline gap-x-3 px-4 py-3 hover:bg-raised">
                  <span className="font-bold">{t.title}</span>
                  <span className="text-sm text-muted">{categoryLabel(t.category)}, {t.reply_count} {t.reply_count === 1 ? 'reply' : 'replies'}, {timeAgo(t.created_at)}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : <p className="text-muted">No threads yet.</p>}
      </section>
    </div>
  );
}
