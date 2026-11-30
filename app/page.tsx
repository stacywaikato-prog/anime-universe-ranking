import Link from 'next/link';
import { VoteCard } from '@/components/vote-card';
import { Avatar, ClassScale, DisputeBadge, RankChange, ScoreRange, SectionTitle, TierBadge } from '@/components/ui';
import { allRefs, defaultVersion, getRoster } from '@/lib/repo';

export const revalidate = 600;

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
  const pool = await allRefs({ combatantsOnly: true });

  return (
    <div className="space-y-12">
      <section className="max-w-3xl">
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Who would actually win?</h1>
        <p className="mt-3 text-muted">
          {ranked.length} anime characters ranked by evidence from canon and weighted community votes.
          Every score comes with a range, so you can see what is settled and what is still disputed.
        </p>
      </section>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
        <section className="min-w-0">
          <SectionTitle title="Top 10" sub="Strongest canon version of each character"
            action={<Link className="link text-sm" href="/leaderboard">Full leaderboard →</Link>} />
          <ol className="card divide-y divide-line">
            {top.map(({ c, v }) => (
              <li key={c.id}>
                <Link href={`/c/${c.slug}`} className="flex items-center gap-3 px-4 py-3 hover:bg-raised">
                  <span className="w-6 text-right text-sm font-semibold tabular text-muted">{v.entry.rank}</span>
                  <Avatar name={c.name} src={c.image_url} size={32} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{c.name}</span>
                    <span className="block truncate text-xs text-faint">{c.universe.name} · {v.label}</span>
                  </span>
                  <span className="hidden sm:block"><TierBadge tier={v.entry.tier} /></span>
                  <span className="hidden w-48 md:block"><ScoreRange compact mu={v.entry.overall} low={v.entry.overall_low} high={v.entry.overall_high} /></span>
                  <span className="w-10 text-right font-semibold tabular md:hidden">{Math.round(v.entry.overall)}</span>
                </Link>
              </li>
            ))}
          </ol>
          <div className="mt-3"><ClassScale /></div>
        </section>

        <aside className="min-w-0 space-y-8">
          <VoteCard pool={pool} compact />
          {movers.length > 0 && (
            <section>
              <h2 className="mb-2 font-semibold">Biggest movers this week</h2>
              <ul className="card divide-y divide-line text-sm">
                {movers.map(({ c, v }) => (
                  <li key={c.id} className="flex justify-between px-4 py-2">
                    <Link className="hover:text-accent" href={`/c/${c.slug}`}>{c.name}</Link>
                    <RankChange change={v.entry.rank_change_7d} />
                  </li>
                ))}
              </ul>
            </section>
          )}
          <section>
            <h2 className="mb-2 font-semibold">Most disputed</h2>
            <ul className="card divide-y divide-line text-sm">
              {disputed.map(({ c, v }) => (
                <li key={c.id} className="flex items-center justify-between gap-2 px-4 py-2">
                  <Link className="hover:text-accent" href={`/c/${c.slug}`}>{c.name}</Link>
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
