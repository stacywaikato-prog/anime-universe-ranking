import { NewsList } from '@/components/news';
import { getNews } from '@/lib/news';
import Link from 'next/link';
import type { Metadata } from 'next';
import { VoteCard } from '@/components/vote-card';
import { Avatar, ClassScale, DisputeBadge, RankChange, ScoreRange, SectionTitle, TierBadge } from '@/components/ui';
import { allRefs, defaultVersion, getRoster } from '@/lib/repo';
import { ldJson, siteJsonLd } from '@/lib/seo';

export const revalidate = 600;

// The home page names itself as the canonical address. The layout's relative './' resolves to
// '/index' on the home route, which points Google at a duplicate address instead of the real one.
export const metadata: Metadata = { alternates: { canonical: '/' } };

export default async function Home() {
  const roster = await getRoster();
  const ranked = roster.characters
    .filter((c) => c.is_combatant)
    .map((c) => ({ c, v: defaultVersion(c) }))
    .filter((x) => x.v.entry.rank)
    .sort((a, b) => a.v.entry.rank! - b.v.entry.rank!);
  const top = ranked.slice(0, 10);
  const movers = ranked.filter((x) => x.v.entry.rank_change_7d).sort((a, b) =>
    Math.abs(b.v.entry.rank_change_7d!) - Math.abs(a.v.entry.rank_change_7d!)).slice(0, 5);
  const disputed = [...ranked].sort((a, b) =>
    (b.v.entry.overall_high - b.v.entry.overall_low) - (a.v.entry.overall_high - a.v.entry.overall_low)).slice(0, 5);
  const [pool, news] = await Promise.all([allRefs({ combatantsOnly: true }), getNews({ limit: 5 })]);
  const chars = roster.characters.map((c) => ({ id: c.id, slug: c.slug, name: c.name }));

  return (
    <div className="space-y-12">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(siteJsonLd) }} />
      <section className="grid items-center gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className="max-w-xl">
          <h1 className="text-5xl sm:text-6xl">Who would actually win?</h1>
          <p className="mt-5 text-lg leading-relaxed text-muted">
            {ranked.length} anime characters, ranked by what they did in canon and by fans voting on head-to-head fights.
            Every score shows its range, so you can see which fights are settled and which are still argued over.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/vote" className="btn-primary">Start voting</Link>
            <Link href="/leaderboard" className="btn-ghost">See the leaderboard</Link>
          </div>
        </div>
        <VoteCard pool={pool} compact />
      </section>

      <section aria-labelledby="gauntlet" className="card flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 id="gauntlet" className="text-3xl">Daily Gauntlet</h2>
          <p className="mt-1 text-muted">Five opponents, five stats, seven fighters. One go a day, no sign-in.</p>
        </div>
        <Link href="/play" className="btn-primary shrink-0">Play today&apos;s gauntlet</Link>
      </section>

      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_340px]">
        <section className="min-w-0">
          <SectionTitle title="Top 10" sub="Strongest canon version of each character"
            action={<Link className="link text-sm" href="/leaderboard">See the Top 100</Link>} />
          <ol className="card divide-y divide-rule">
            {top.map(({ c, v }) => (
              <li key={c.id}>
                <Link href={`/c/${c.slug}`}
                  className="group flex cursor-pointer items-center gap-4 pr-4 transition-colors duration-150 hover:bg-raised">
                  <span className={`font-display w-14 shrink-0 text-center text-3xl tabular ${v.entry.rank! <= 3 ? 'text-accent' : 'text-ink'}`}>
                    {v.entry.rank}
                  </span>
                  <Avatar name={c.name} src={c.image_url} size={44} eager={v.entry.rank! <= 3} />
                  <span className="min-w-0 flex-1 py-3">
                    <span className="block truncate font-bold group-hover:underline decoration-2">{c.name}</span>
                    <span className="block truncate text-sm text-muted">{c.universe.name}, {v.label}</span>
                  </span>
                  <span className="hidden sm:block"><TierBadge tier={v.entry.tier} /></span>
                  <span className="hidden w-48 md:block"><ScoreRange compact mu={v.entry.overall} low={v.entry.overall_low} high={v.entry.overall_high} /></span>
                  <span className="font-display w-10 text-right text-2xl tabular md:hidden">{Math.round(v.entry.overall)}</span>
                </Link>
              </li>
            ))}
          </ol>
          <div className="mt-3"><ClassScale /></div>
        </section>

        <aside className="min-w-0 space-y-8">
          {news.length > 0 && (
            <section>
              <div className="mb-3 flex items-baseline justify-between gap-2">
                <h2 className="text-2xl">Latest news</h2>
                <Link className="link text-sm" href="/news">All news</Link>
              </div>
              <NewsList items={news} characters={chars} compact />
            </section>
          )}
          {movers.length > 0 && (
            <section>
              <h2 className="mb-3 text-2xl">Biggest movers this week</h2>
              <ul className="card divide-y divide-rule text-sm">
                {movers.map(({ c, v }) => (
                  <li key={c.id} className="flex justify-between px-4 py-2">
                    <Link className="font-bold hover:text-accent" href={`/c/${c.slug}`}>{c.name}</Link>
                    <RankChange change={v.entry.rank_change_7d} />
                  </li>
                ))}
              </ul>
            </section>
          )}
          <section>
            <h2 className="mb-3 text-2xl">Most disputed</h2>
            <ul className="card divide-y divide-rule text-sm">
              {disputed.map(({ c, v }) => (
                <li key={c.id} className="flex items-center justify-between gap-2 px-4 py-2">
                  <Link className="font-bold hover:text-accent" href={`/c/${c.slug}`}>{c.name}</Link>
                  <span className="text-xs text-muted tabular">{Math.round(v.entry.overall_low)}–{Math.round(v.entry.overall_high)}</span>
                  <DisputeBadge level={v.entry.dispute} />
                </li>
              ))}
            </ul>
          </section>
        </aside>
      </div>
    </div>
  );
}
