import type { Metadata } from 'next';
import { Gauntlet } from '@/components/gauntlet';
import { PRODUCTION_URL } from '@/lib/config';
import { GAUNTLET_STATS, type Fighter } from '@/lib/gauntlet';
import { defaultVersion, getRoster } from '@/lib/repo';

export const revalidate = 600;

export const metadata: Metadata = {
  title: 'Daily Gauntlet: the anime power game',
  description: 'Five opponents, five stats, seven fighters. A new anime power puzzle every day, the same for everyone. Free, no sign-in.',
};

export default async function PlayPage() {
  const { characters } = await getRoster();
  const roster: Fighter[] = characters.filter((c) => c.is_combatant).map((c) => {
    const { dimensions } = defaultVersion(c).entry;
    return {
      slug: c.slug, name: c.name, series: c.universe.name, image: c.image_url,
      // Evidence scores, which daytime votes don't move, so the puzzle stays put all day.
      stats: Object.fromEntries(GAUNTLET_STATS.map((s) => [s, dimensions[s].power])) as Fighter['stats'],
    };
  });
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header className="space-y-3">
        <h1 className="text-5xl sm:text-6xl">Daily Gauntlet</h1>
        <p className="text-muted">
          Beat five opponents, each on a different stat. You have seven fighters and can use each one once.
          Stats stay hidden until the fight, so save the right fighter for the right round.
        </p>
      </header>
      <Gauntlet roster={roster} siteUrl={PRODUCTION_URL} canSkipDays={process.env.VERCEL_ENV !== 'production'} />
    </div>
  );
}
